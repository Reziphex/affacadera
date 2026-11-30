import { useCallback, useEffect, useRef, useState } from 'react';

function getRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

// Domain-aware Indonesian public-service transcript normalizer
export function normalizeIndonesianTranscript(raw) {
  if (!raw) return '';
  let text = String(raw)
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  // Filter classic Whisper room-silence hallucinations
  const lower = text.toLowerCase();
  const hallucinations = [
    'terima kasih telah menonton',
    'terima kasih sudah menonton',
    'jangan lupa subscribe',
    'subtitles by',
    'subtitle oleh',
    'musik',
    '[musik]',
    '(musik)',
  ];
  if (hallucinations.some((h) => lower === h || lower === `${h}.`)) {
    return '';
  }

  // Normalize common Indonesian counter administrative terms
  const replacements = [
    [/\b(?:e\s*-?\s*k\s*t\s*p|ektp|i\s*-?\s*ktp|iktp|eh\s+ktp)\b/gi, 'e-KTP'],
    [/\b(?:k\s*t\s*p)\b/gi, 'KTP'],
    [/\bkartu\s+keluarga\b/gi, 'Kartu Keluarga'],
    [/\b(?:k\s*k)\b/g, 'KK'],
    [/\brt\s*(?:\/|atau|dan|\s)\s*rw\b/gi, 'RT/RW'],
    [/\b(?:s\s*k\s*t\s*m|sktm)\b/gi, 'SKTM'],
    [/\b(?:b\s*p\s*j\s*s|bpjs)\b/gi, 'BPJS'],
    [/\bbisindo\b/gi, 'BISINDO'],
    [/\bpuskesmas\b/gi, 'Puskesmas'],
    [/\bfoto\s+kopi\b/gi, 'fotokopi'],
  ];

  for (const [pattern, target] of replacements) {
    text = text.replace(pattern, target);
  }

  // Capitalize first character cleanly
  text = text.charAt(0).toUpperCase() + text.slice(1);
  return text;
}

let whisperPipelinePromise = null;

async function getWhisperTranscriber(onProgress) {
  if (!whisperPipelinePromise) {
    whisperPipelinePromise = (async () => {
      const mod = await import(
        /* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.2'
      );
      mod.env.allowLocalModels = false;

      // Always run on deterministic WASM (avoids Windows WebGPU q4 shader crashes).
      // Primary: whisper-base (fp32 encoder + q8 decoder) for solid Indonesian accuracy;
      // Fallback: whisper-tiny if memory or download fails.
      const candidates = [
        {
          modelId: 'onnx-community/whisper-base',
          options: {
            device: 'wasm',
            dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' },
          },
        },
        {
          modelId: 'onnx-community/whisper-tiny',
          options: {
            device: 'wasm',
            dtype: 'q8',
          },
        },
      ];

      let lastErr = null;
      for (const candidate of candidates) {
        try {
          return await mod.pipeline('automatic-speech-recognition', candidate.modelId, {
            ...candidate.options,
            progress_callback: (info) => {
              if (info && typeof info.progress === 'number') {
                onProgress?.(Math.round(info.progress));
              }
            },
          });
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error('Whisper model initialization failed');
    })().catch((err) => {
      whisperPipelinePromise = null;
      throw err;
    });
  }
  return whisperPipelinePromise;
}

/**
 * Resample raw Float32 PCM chunks directly from AudioContext sampleRate -> 16 kHz mono,
 * then apply DC offset removal -> VAD silence trim -> Peak Gain Normalization (0.88).
 * Eliminates MediaRecorder / decodeAudioData EncodingError across all browsers!
 */
function prepareClean16kFromPcm(pcmChunks, inputSampleRate) {
  if (!pcmChunks || pcmChunks.length === 0) return null;
  let totalLen = 0;
  for (let i = 0; i < pcmChunks.length; i += 1) totalLen += pcmChunks[i].length;
  if (totalLen < Math.round(inputSampleRate * 0.15)) return null;

  const merged = new Float32Array(totalLen);
  let writeOffset = 0;
  for (let i = 0; i < pcmChunks.length; i += 1) {
    merged.set(pcmChunks[i], writeOffset);
    writeOffset += pcmChunks[i].length;
  }

  // Linear downsample to 16,000 Hz
  const targetRate = 16000;
  const ratio = inputSampleRate / targetRate;
  const outLen = Math.max(1, Math.floor(merged.length / ratio));
  const raw = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = merged[idx] || 0;
    const s1 = merged[Math.min(idx + 1, merged.length - 1)] || 0;
    raw[i] = s0 + (s1 - s0) * frac;
  }

  if (raw.length < 1600) return null; // Ignore < 0.1s clicks

  // 1. Remove DC offset
  let mean = 0;
  for (let i = 0; i < raw.length; i += 1) mean += raw[i];
  mean /= raw.length;

  const centered = new Float32Array(raw.length);
  let maxAbs = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const v = raw[i] - mean;
    centered[i] = v;
    const a = Math.abs(v);
    if (a > maxAbs) maxAbs = a;
  }

  if (maxAbs < 0.006) return null; // Pure silence

  // 2. Frame-level VAD trim (20ms = 320 samples) with 320ms pre-pad & 400ms post-pad
  const win = 320;
  const energyThreshold = Math.max(0.005, maxAbs * 0.07);
  let firstVoiceSample = -1;
  let lastVoiceSample = -1;

  for (let start = 0; start + win <= centered.length; start += win) {
    let sumSq = 0;
    for (let j = start; j < start + win; j += 1) {
      sumSq += centered[j] * centered[j];
    }
    const rms = Math.sqrt(sumSq / win);
    if (rms >= energyThreshold) {
      if (firstVoiceSample === -1) firstVoiceSample = start;
      lastVoiceSample = start + win;
    }
  }

  if (firstVoiceSample === -1) return null;

  const trimStart = Math.max(0, firstVoiceSample - Math.round(0.32 * targetRate));
  const trimEnd = Math.min(centered.length, lastVoiceSample + Math.round(0.4 * targetRate));
  const trimmed = centered.subarray(trimStart, trimEnd);

  if (trimmed.length < 3200) return null; // < 0.2s noise burst

  // 3. Peak normalize to 0.88 for crisp mel-spectrogram dynamic range
  let trimPeak = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const a = Math.abs(trimmed[i]);
    if (a > trimPeak) trimPeak = a;
  }
  const gain = trimPeak > 0.001 ? Math.min(12.0, 0.88 / trimPeak) : 1.0;
  const normalized = new Float32Array(trimmed.length);
  for (let i = 0; i < trimmed.length; i += 1) {
    normalized[i] = Math.max(-1, Math.min(1, trimmed[i] * gain));
  }

  return normalized;
}

function mapSpeechError(code) {
  switch (code) {
    case 'not-allowed':
      return 'Izin mikrofon ditolak di browser. Klik ikon pengaturan di sebelah alamat URL atas, izinkan Mikrofon, lalu klik Bicara Live lagi.';
    case 'audio-capture':
      return 'Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain. Periksa pengaturan input suara di perangkat Anda.';
    default:
      return 'Pengenalan suara memerlukan penyesuaian. Anda dapat mencoba lagi atau mengedit teks sebelum dikirim.';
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
  const [audioDevices, setAudioDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');

  const selectedDeviceRef = useRef('');
  useEffect(() => {
    selectedDeviceRef.current = selectedDeviceId;
  }, [selectedDeviceId]);

  const refreshDevices = useCallback(async (requestPermissionIfHidden = false) => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    try {
      let list = await navigator.mediaDevices.enumerateDevices();
      let inputs = list.filter((d) => d.kind === 'audioinput');
      const hasLabels = inputs.some((d) => Boolean(d.label));

      if (!hasLabels && requestPermissionIfHidden && navigator.mediaDevices.getUserMedia) {
        const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
        tmp.getTracks().forEach((t) => t.stop());
        permissionCheckedRef.current = true;
        list = await navigator.mediaDevices.enumerateDevices();
        inputs = list.filter((d) => d.kind === 'audioinput');
      }

      const formatted = inputs.map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Mikrofon ${idx + 1}`,
      }));
      setAudioDevices(formatted);
      return formatted;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    refreshDevices(false);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.addEventListener) {
      return undefined;
    }
    const onDeviceChange = () => {
      refreshDevices(false);
    };
    navigator.mediaDevices.addEventListener('devicechange', onDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', onDeviceChange);
    };
  }, [refreshDevices]);

  const recognitionRef = useRef(null);
  const wantListeningRef = useRef(false);
  const permissionCheckedRef = useRef(false);
  const pendingInterimRef = useRef('');
  const restartTimerRef = useRef(null);
  const langFallbackRef = useRef('id-ID');
  const nativeWatchdogRef = useRef(null);
  const gotAnyNativeResultRef = useRef(false);

  const mediaStreamRef = useRef(null);
  const processorRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);
  const pcmChunksRef = useRef([]);
  const flushPcmUtteranceRef = useRef(null);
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

  const emitCleanSegment = useCallback((rawText) => {
    const cleaned = normalizeIndonesianTranscript(rawText);
    if (cleaned) {
      onFinalRef.current?.(cleaned);
      return true;
    }
    return false;
  }, []);

  const flushPendingInterim = useCallback(() => {
    const text = pendingInterimRef.current.trim();
    if (text) {
      pendingInterimRef.current = '';
      setInterimText('');
      return emitCleanSegment(text);
    }
    return false;
  }, [emitCleanSegment]);

  const cleanupWhisperStream = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    flushPcmUtteranceRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    pcmChunksRef.current = [];
    speechDetectedInChunkRef.current = false;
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

      if (processorRef.current) {
        if (!abort && speechDetectedInChunkRef.current) {
          flushPcmUtteranceRef.current?.(false);
        }
        cleanupWhisperStream();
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
          }, 420);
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

  // High-Accuracy Local Whisper Engine (Whisper-Small WebGPU / Whisper-Base FP32 + VAD Trim + Gain Norm)
  const startWhisperFallback = useCallback(async () => {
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
      const targetId = selectedDeviceRef.current;
      const audioConstraints = {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(targetId && targetId !== 'default' ? { deviceId: { exact: targetId } } : {}),
      };
      stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      permissionCheckedRef.current = true;
      refreshDevices(false);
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
          'Gagal mengunduh model suara akurat. Pastikan internet aktif atau gunakan Google Chrome / Microsoft Edge.',
        );
      });

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    audioCtxRef.current = audioCtx;
    const inputSampleRate = audioCtx.sampleRate || 48000;
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);

    // Direct Web Audio PCM capture (zero MediaRecorder / decodeAudioData failures!)
    const processor = audioCtx.createScriptProcessor(4096, 1, 1);
    const silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;
    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(audioCtx.destination);
    processorRef.current = processor;

    pcmChunksRef.current = [];
    speechDetectedInChunkRef.current = false;
    lastVoiceAtRef.current = Date.now();

    processor.onaudioprocess = (ev) => {
      if (!wantListeningRef.current) return;
      const input = ev.inputBuffer.getChannelData(0);
      // Copy buffer slice so Web Audio can reuse the underlying memory safely
      pcmChunksRef.current.push(new Float32Array(input));
      // Cap rolling idle buffer (~20s max) so memory stays minimal
      if (pcmChunksRef.current.length > 260) {
        pcmChunksRef.current.shift();
      }
    };

    const flushPcmUtterance = async (forceCommit = false) => {
      const captured = pcmChunksRef.current;
      const hadVoice = forceCommit || speechDetectedInChunkRef.current;
      pcmChunksRef.current = [];
      speechDetectedInChunkRef.current = false;
      lastVoiceAtRef.current = Date.now();

      if (!hadVoice || captured.length === 0) return;

      const pcm16k = prepareClean16kFromPcm(captured, inputSampleRate);
      if (!pcm16k) return;

      setTranscribing(true);
      setInterimText('Menerjemahkan rekaman suara ke teks Bahasa Indonesia...');
      try {
        const transcriber = await getWhisperTranscriber((pct) => setModelProgress(pct));
        setModelProgress(100);
        const out = await transcriber(pcm16k, {
          language: 'indonesian',
          task: 'transcribe',
          chunk_length_s: 30,
          stride_length_s: 5,
          return_timestamps: false,
        });
        setInterimText('');
        emitCleanSegment(out?.text || '');
      } catch (err) {
        console.error('[Affacadera Whisper]', err);
        setInterimText('');
        setError('Gagal memproses suara. Ucapkan dengan jelas di dekat mic atau gunakan Mode Ketik.');
      } finally {
        setTranscribing(false);
      }
    };
    flushPcmUtteranceRef.current = flushPcmUtterance;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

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
      if (rms > 0.018) {
        speechDetectedInChunkRef.current = true;
        lastVoiceAtRef.current = now;
        setSpeechActive(true);
      } else if (now - lastVoiceAtRef.current > 450) {
        setSpeechActive(false);
      }

      // Wait 1.95s of silence after speech so natural mid-sentence pauses don't chop sentences!
      if (
        speechDetectedInChunkRef.current &&
        now - lastVoiceAtRef.current > 1950
      ) {
        flushPcmUtterance(false);
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);

    return true;
  }, [cleanupWhisperStream, emitCleanSegment]);

  // Primary Engine: Continuous Full-Sentence Native Cloud SpeechRecognition (id-ID)
  const startListening = useCallback(async () => {
    if (!window.isSecureContext) {
      setError(
        'Mikrofon browser hanya aktif pada koneksi aman (HTTPS / localhost).',
      );
      onFallbackRef.current?.();
      return false;
    }

    stopListening(true);
    setError('');
    setInterimText('');
    setNativeStalled(false);
    pendingInterimRef.current = '';

    const Ctor = getRecognitionCtor();
    const isBrave = typeof navigator !== 'undefined' && Boolean(navigator.brave);
    const chosenId = selectedDeviceRef.current;
    const isSpecificNonDefaultMic = Boolean(chosenId && chosenId !== 'default');

    // Use Whisper + exact getUserMedia deviceId when user picked a specific non-default mic
    // (because native Web Speech API only reads the OS default mic), or when SpeechRecognition is unavailable/blocked.
    if (!Ctor || isBrave || isSpecificNonDefaultMic) {
      return startWhisperFallback();
    }

    // Ensure mic permission dialog finishes BEFORE SpeechRecognition starts
    if (!permissionCheckedRef.current && navigator.mediaDevices?.getUserMedia) {
      setInitializing(true);
      try {
        const preStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        preStream.getTracks().forEach((t) => t.stop());
        permissionCheckedRef.current = true;
        refreshDevices(false);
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

    // Gentle non-destructive helper prompt if 8s pass with zero native events (e.g. Opera GX)
    nativeWatchdogRef.current = window.setTimeout(() => {
      if (wantListeningRef.current && !gotAnyNativeResultRef.current) {
        setNativeStalled(true);
      }
    }, 8000);

    const launchContinuousSession = () => {
      if (!wantListeningRef.current) return;
      const RecCtor = getRecognitionCtor();
      if (!RecCtor) return;

      const rec = new RecCtor();
      rec.lang = langFallbackRef.current;
      rec.interimResults = true;
      rec.continuous = true; // Full-sentence context prevents mid-word syllable chopping!
      rec.maxAlternatives = 3;

      let processedCount = 0;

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
        setNativeStalled(false);
        if (nativeWatchdogRef.current) {
          window.clearTimeout(nativeWatchdogRef.current);
          nativeWatchdogRef.current = null;
        }

        let interimBuf = '';
        for (let i = processedCount; i < event.results.length; i += 1) {
          const result = event.results[i];
          // Pick highest-confidence non-empty alternative
          let bestTranscript = '';
          let bestConf = -1;
          for (let a = 0; a < result.length; a += 1) {
            const alt = result[a];
            const t = alt?.transcript?.trim() || '';
            const c = typeof alt?.confidence === 'number' ? alt.confidence : 0;
            if (t && c >= bestConf) {
              bestConf = c;
              bestTranscript = t;
            }
          }
          if (!bestTranscript && result[0]?.transcript) {
            bestTranscript = result[0].transcript.trim();
          }

          if (result.isFinal) {
            processedCount = i + 1;
            pendingInterimRef.current = '';
            if (bestTranscript) {
              emitCleanSegment(bestTranscript);
            }
          } else if (bestTranscript) {
            interimBuf += (interimBuf ? ' ' : '') + bestTranscript;
          }
        }

        pendingInterimRef.current = interimBuf;
        setInterimText(interimBuf);
      };

      rec.onerror = (event) => {
        const code = event?.error;
        setSpeechActive(false);

        if (code === 'aborted' || code === 'no-speech') {
          return;
        }

        if (code === 'language-not-supported' && langFallbackRef.current === 'id-ID') {
          langFallbackRef.current = 'id';
          return;
        }

        // Opera GX / Brave / Edge w/ disabled OS speech throws network or service-not-allowed -> switch to Whisper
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

        if (pendingInterimRef.current.trim()) {
          flushPendingInterim();
        }

        if (wantListeningRef.current) {
          restartTimerRef.current = window.setTimeout(() => {
            launchContinuousSession();
          }, 120);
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

    launchContinuousSession();
    return true;
  }, [emitCleanSegment, flushPendingInterim, startWhisperFallback, stopListening]);

  const switchToFallbackEngine = useCallback(() => {
    stopListening(true);
    startWhisperFallback();
  }, [startWhisperFallback, stopListening]);

  const commitCurrentUtterance = useCallback(() => {
    if (engineMode === 'whisper' && flushPcmUtteranceRef.current) {
      flushPcmUtteranceRef.current(true);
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

  const selectAudioDevice = useCallback(
    (nextDeviceId) => {
      selectedDeviceRef.current = nextDeviceId;
      setSelectedDeviceId(nextDeviceId);
      if (wantListeningRef.current) {
        stopListening(true);
        window.setTimeout(() => {
          startListening();
        }, 120);
      }
    },
    [startListening, stopListening],
  );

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
    audioDevices,
    selectedDeviceId,
    selectAudioDevice,
    refreshDevices,
    startListening,
    stopListening,
    commitCurrentUtterance,
    switchToFallbackEngine,
    clearError,
  };
}
