import { useCallback, useEffect, useRef, useState } from 'react';

function getRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

// Singleton cache for in-browser Whisper fallback (loaded ONLY if native Web Speech fails or stalls)
let whisperPipelinePromise = null;

async function getWhisperTranscriber(onProgress) {
  if (!whisperPipelinePromise) {
    whisperPipelinePromise = (async () => {
      const mod = await import(
        /* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.2'
      );
      mod.env.allowLocalModels = false;
      return mod.pipeline('automatic-speech-recognition', 'onnx-community/whisper-tiny', {
        dtype: 'q8',
        progress_callback: (info) => {
          if (info && typeof info.progress === 'number') {
            onProgress?.(Math.round(info.progress));
          }
        },
      });
    })().catch((err) => {
      whisperPipelinePromise = null;
      throw err;
    });
  }
  return whisperPipelinePromise;
}

async function blobTo16kHzFloat32(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const tempCtx = new AudioCtx();
  try {
    const decoded = await tempCtx.decodeAudioData(arrayBuffer.slice(0));
    const targetRate = 16000;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, frameCount, targetRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0);
  } finally {
    tempCtx.close().catch(() => {});
  }
}

function mapSpeechError(code) {
  switch (code) {
    case 'not-allowed':
      return 'Izin mikrofon ditolak di browser. Klik ikon gembok/pengaturan di sebelah URL atas, izinkan Mikrofon, lalu klik Bicara Live lagi.';
    case 'audio-capture':
      return 'Mikrofon tidak terdeteksi atau sedang dikunci aplikasi lain. Periksa pengaturan mikrofon perangkat Anda.';
    default:
      return 'Pengenalan suara membutuhkan penyesuaian. Anda tetap bisa mencoba lagi atau mengetik langsung.';
  }
}

export function useSpeechToText({ onFinalSegment, onErrorFallback } = {}) {
  const hasNativeCtor = Boolean(getRecognitionCtor());
  const hasMediaDevices =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  const supported = hasNativeCtor || hasMediaDevices;
  const isSecure = typeof window === 'undefined' ? true : Boolean(window.isSecureContext);

  const [listening, setListening] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [engineMode, setEngineMode] = useState('native'); // 'native' | 'whisper'
  const [modelProgress, setModelProgress] = useState(null);
  const [transcribing, setTranscribing] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [speechActive, setSpeechActive] = useState(false);
  const [nativeStalled, setNativeStalled] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState('');

  const recognitionRef = useRef(null);
  const wantListeningRef = useRef(false);
  const permissionCheckedRef = useRef(false);
  const pendingInterimRef = useRef('');
  const restartTimerRef = useRef(null);
  const langFallbackRef = useRef('id-ID');
  const nativeWatchdogRef = useRef(null);
  const gotAnyNativeResultRef = useRef(false);
  const emptyNativeCyclesRef = useRef(0);

  // Fallback recorder refs
  const mediaStreamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);
  const chunksRef = useRef([]);
  const speechDetectedInChunkRef = useRef(false);
  const lastVoiceAtRef = useRef(0);

  const onFinalRef = useRef(onFinalSegment);
  const onFallbackRef = useRef(onErrorFallback);

  useEffect(() => {
    onFinalRef.current = onFinalSegment;
  }, [onFinalSegment]);

  useEffect(() => {
    onFallbackRef.current = onErrorFallback;
  }, [onErrorFallback]);

  const flushPendingInterim = useCallback(() => {
    const text = pendingInterimRef.current.trim();
    if (text) {
      pendingInterimRef.current = '';
      setInterimText('');
      onFinalRef.current?.(text);
      return true;
    }
    return false;
  }, []);

  const cleanupWhisperStream = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevel(0);
    setSpeechActive(false);
  }, []);

  const stopListening = useCallback(
    (abort = false) => {
      wantListeningRef.current = false;
      setInitializing(false);
      setNativeStalled(false);

      if (restartTimerRef.current) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
      if (nativeWatchdogRef.current) {
        window.clearTimeout(nativeWatchdogRef.current);
        nativeWatchdogRef.current = null;
      }

      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        if (abort) {
          chunksRef.current = [];
          speechDetectedInChunkRef.current = false;
          cleanupWhisperStream();
        } else {
          try {
            mediaRecorderRef.current.stop();
          } catch {
            cleanupWhisperStream();
          }
        }
      } else {
        cleanupWhisperStream();
      }

      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        if (abort) {
          pendingInterimRef.current = '';
          setInterimText('');
          try {
            rec.abort();
          } catch {
            // Ignore
          }
        } else {
          try {
            rec.stop();
          } catch {
            flushPendingInterim();
          }
          window.setTimeout(() => {
            flushPendingInterim();
          }, 380);
        }
      } else if (!abort) {
        flushPendingInterim();
      }

      setListening(false);
      if (abort) {
        setInterimText('');
      }
    },
    [cleanupWhisperStream, flushPendingInterim],
  );

  useEffect(() => {
    return () => {
      stopListening(true);
    };
  }, [stopListening]);

  // Fallback Mode: MediaRecorder + In-Browser Whisper (id) with Live Audio Level & Silence Auto-Commit
  const startWhisperFallback = useCallback(
    async () => {
      if (restartTimerRef.current) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
      if (nativeWatchdogRef.current) {
        window.clearTimeout(nativeWatchdogRef.current);
        nativeWatchdogRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }

      cleanupWhisperStream();
      setEngineMode('whisper');
      setNativeStalled(false);
      setInitializing(true);

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch {
        setInitializing(false);
        wantListeningRef.current = false;
        setListening(false);
        setError(mapSpeechError('not-allowed'));
        onFallbackRef.current?.();
        return false;
      }

      mediaStreamRef.current = stream;
      wantListeningRef.current = true;
      setListening(true);
      setInitializing(false);
      setError('');

      setModelProgress((prev) => (prev === 100 ? 100 : 1));
      getWhisperTranscriber((pct) => setModelProgress(pct))
        .then(() => setModelProgress(100))
        .catch(() => {
          setError(
            'Gagal mengunduh model suara lokal. Pastikan internet aktif atau gunakan Google Chrome.',
          );
        });

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const startRecorderSegment = () => {
        if (!wantListeningRef.current || !mediaStreamRef.current) return;
        chunksRef.current = [];
        speechDetectedInChunkRef.current = false;
        lastVoiceAtRef.current = Date.now();

        let recorder;
        try {
          recorder = new MediaRecorder(mediaStreamRef.current);
        } catch {
          setError('Perekam audio browser tidak didukung. Gunakan Mode Ketik.');
          stopListening(true);
          return;
        }

        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            chunksRef.current.push(e.data);
          }
        };

        recorder.onstop = async () => {
          const recordedChunks = chunksRef.current;
          const hadVoice = speechDetectedInChunkRef.current;
          chunksRef.current = [];
          speechDetectedInChunkRef.current = false;

          const shouldContinue = wantListeningRef.current;
          if (shouldContinue && mediaStreamRef.current) {
            startRecorderSegment();
          } else {
            cleanupWhisperStream();
          }

          if (!hadVoice || recordedChunks.length === 0) {
            return;
          }

          const blob = new Blob(recordedChunks, { type: recorder.mimeType || 'audio/webm' });
          setTranscribing(true);
          setInterimText('Memproses ucapan Bahasa Indonesia...');
          try {
            const transcriber = await getWhisperTranscriber((pct) => setModelProgress(pct));
            setModelProgress(100);
            const pcm16k = await blobTo16kHzFloat32(blob);
            const out = await transcriber(pcm16k, {
              language: 'indonesian',
              task: 'transcribe',
            });
            const text = (out?.text || '').trim();
            setInterimText('');
            if (text && !/^\[.*\]$|^\(.*\)$/.test(text)) {
              onFinalRef.current?.(text);
            }
          } catch {
            setInterimText('');
            setError('Gagal memproses rekaman suara. Coba bicara ulang atau ketik langsung.');
          } finally {
            setTranscribing(false);
          }
        };

        recorder.start(250);
      };

      startRecorderSegment();

      const tick = () => {
        if (!audioCtxRef.current || !wantListeningRef.current) return;
        analyser.getByteTimeDomainData(dataArray);
        let sumSq = 0;
        for (let i = 0; i < dataArray.length; i += 1) {
          const norm = (dataArray[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / dataArray.length);
        const pct = Math.min(100, Math.round(rms * 380));
        setMicLevel(pct);

        const now = Date.now();
        if (rms > 0.02) {
          speechDetectedInChunkRef.current = true;
          lastVoiceAtRef.current = now;
          setSpeechActive(true);
        } else if (now - lastVoiceAtRef.current > 400) {
          setSpeechActive(false);
        }

        if (
          speechDetectedInChunkRef.current &&
          now - lastVoiceAtRef.current > 1450 &&
          mediaRecorderRef.current?.state === 'recording'
        ) {
          try {
            mediaRecorderRef.current.stop();
          } catch {
            // Ignore
          }
        }

        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);

      return true;
    },
    [cleanupWhisperStream, stopListening],
  );

  // Primary Mode: Native Web Speech API (Short-turn auto-restarting loop + Edge/Safari interim flush)
  const startListening = useCallback(async () => {
    if (!window.isSecureContext) {
      setError(
        'Mikrofon browser hanya aktif di URL HTTPS atau localhost. Buka lewat link HTTPS GitHub Pages atau localhost.',
      );
      onFallbackRef.current?.();
      return false;
    }

    stopListening(true);
    setError('');
    setInterimText('');
    setNativeStalled(false);
    pendingInterimRef.current = '';
    emptyNativeCyclesRef.current = 0;

    const Ctor = getRecognitionCtor();
    const isBrave = typeof navigator !== 'undefined' && Boolean(navigator.brave);
    const isEdge = typeof navigator !== 'undefined' && /\bEdg\//.test(navigator.userAgent || '');

    // Brave & Firefox lack working Google Web Speech endpoints; Edge on Windows often has OS Online Speech disabled
    if (!Ctor || isBrave) {
      return startWhisperFallback();
    }

    // One-time pre-flight getUserMedia check so browser permission dialog completes BEFORE SpeechRecognition starts
    if (!permissionCheckedRef.current && navigator.mediaDevices?.getUserMedia) {
      setInitializing(true);
      try {
        const preStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        preStream.getTracks().forEach((t) => t.stop());
        permissionCheckedRef.current = true;
      } catch {
        setInitializing(false);
        setError(mapSpeechError('not-allowed'));
        onFallbackRef.current?.();
        return false;
      }
      setInitializing(false);
    }

    wantListeningRef.current = true;
    setEngineMode('native');
    setListening(true);
    gotAnyNativeResultRef.current = false;

    // Watchdog: if native SpeechRecognition produces 0 words within 5.5s (common on Edge when Windows Speech is off),
    // surface 1-click Whisper switch (or auto-switch on Edge)
    nativeWatchdogRef.current = window.setTimeout(() => {
      if (!wantListeningRef.current || gotAnyNativeResultRef.current) return;
      if (isEdge) {
        startWhisperFallback();
      } else {
        setNativeStalled(true);
      }
    }, 5500);

    const launchCycle = () => {
      if (!wantListeningRef.current) return;
      const RecCtor = getRecognitionCtor();
      if (!RecCtor) return;

      const rec = new RecCtor();
      rec.lang = langFallbackRef.current;
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      let emittedFinalInCycle = false;

      rec.onstart = () => {
        if (!wantListeningRef.current) {
          try {
            rec.abort();
          } catch {
            // Ignore
          }
          return;
        }
        setListening(true);
      };

      rec.onspeechstart = () => {
        setSpeechActive(true);
      };

      rec.onspeechend = () => {
        setSpeechActive(false);
      };

      rec.onresult = (event) => {
        gotAnyNativeResultRef.current = true;
        emptyNativeCyclesRef.current = 0;
        setNativeStalled(false);
        if (nativeWatchdogRef.current) {
          window.clearTimeout(nativeWatchdogRef.current);
          nativeWatchdogRef.current = null;
        }

        let interimBuf = '';
        let finalBuf = '';
        for (let i = event.resultIndex || 0; i < event.results.length; i += 1) {
          const res = event.results[i];
          const txt = res?.[0]?.transcript?.trim() || '';
          if (!txt) continue;
          if (res.isFinal) {
            finalBuf += (finalBuf ? ' ' : '') + txt;
          } else {
            interimBuf += (interimBuf ? ' ' : '') + txt;
          }
        }

        if (finalBuf) {
          emittedFinalInCycle = true;
          pendingInterimRef.current = '';
          setInterimText('');
          onFinalRef.current?.(finalBuf);
        } else {
          pendingInterimRef.current = interimBuf;
          setInterimText(interimBuf);
        }
      };

      rec.onerror = (event) => {
        const code = event?.error;
        setSpeechActive(false);

        if (code === 'aborted') return;

        if (code === 'no-speech') {
          emptyNativeCyclesRef.current += 1;
          if (isEdge && !gotAnyNativeResultRef.current && emptyNativeCyclesRef.current >= 1) {
            recognitionRef.current = null;
            startWhisperFallback();
          }
          return;
        }

        if (code === 'language-not-supported' && langFallbackRef.current === 'id-ID') {
          langFallbackRef.current = 'id';
          return;
        }

        if (
          code === 'network' ||
          code === 'service-not-allowed' ||
          code === 'language-not-supported'
        ) {
          recognitionRef.current = null;
          startWhisperFallback();
          return;
        }

        wantListeningRef.current = false;
        recognitionRef.current = null;
        setError(mapSpeechError(code));
        setListening(false);
        setInterimText('');
        if (code === 'not-allowed' || code === 'audio-capture') {
          onFallbackRef.current?.();
        }
      };

      rec.onend = () => {
        setSpeechActive(false);
        if (recognitionRef.current === rec) {
          recognitionRef.current = null;
        }

        if (!emittedFinalInCycle && pendingInterimRef.current.trim()) {
          flushPendingInterim();
        }

        if (wantListeningRef.current) {
          restartTimerRef.current = window.setTimeout(() => {
            launchCycle();
          }, 90);
        } else {
          setListening(false);
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        recognitionRef.current = null;
        startWhisperFallback();
      }
    };

    launchCycle();
    return true;
  }, [flushPendingInterim, startWhisperFallback, stopListening]);

  const switchToFallbackEngine = useCallback(() => {
    stopListening(true);
    startWhisperFallback();
  }, [startWhisperFallback, stopListening]);

  const commitCurrentUtterance = useCallback(() => {
    if (engineMode === 'whisper' && mediaRecorderRef.current?.state === 'recording') {
      speechDetectedInChunkRef.current = true;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
      return;
    }
    if (flushPendingInterim()) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
      }
    }
  }, [engineMode, flushPendingInterim]);

  const clearError = useCallback(() => setError(''), []);

  return {
    supported,
    isSecure,
    listening,
    initializing,
    transcribing,
    engineMode,
    modelProgress,
    micLevel,
    speechActive,
    nativeStalled,
    interimText,
    error,
    startListening,
    stopListening,
    commitCurrentUtterance,
    switchToFallbackEngine,
    clearError,
  };
}
