import { useCallback, useEffect, useRef, useState } from 'react';

function getRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function mapSpeechError(code) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Izin mikrofon ditolak atau diblokir browser. Pastikan halaman dibuka lewat HTTPS / localhost dan izinkan mikrofon, atau gunakan Mode Ketik / Contoh Ucapan.';
    case 'audio-capture':
      return 'Mikrofon tidak terdeteksi pada perangkat ini. Gunakan Mode Ketik atau Contoh Ucapan.';
    case 'no-speech':
      return 'Suara belum tertangkap jelas. Coba dekatkan mikrofon atau beralih ke Mode Ketik.';
    case 'network':
      return 'Layanan pengenalan suara browser butuh koneksi internet aktif. Gunakan Mode Ketik atau Contoh Ucapan jika sedang offline.';
    default:
      return 'Pengenalan suara terhenti. Anda tetap bisa mengetik langsung atau memakai Contoh Ucapan.';
  }
}

export function useSpeechToText({ onFinalSegment, onErrorFallback } = {}) {
  const supported = Boolean(getRecognitionCtor());
  const isSecure = typeof window === 'undefined' ? true : Boolean(window.isSecureContext);

  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState('');

  const recognitionRef = useRef(null);
  const processedIndexRef = useRef(0);
  const wantListeningRef = useRef(false);
  const onFinalRef = useRef(onFinalSegment);
  const onFallbackRef = useRef(onErrorFallback);

  useEffect(() => {
    onFinalRef.current = onFinalSegment;
  }, [onFinalSegment]);

  useEffect(() => {
    onFallbackRef.current = onErrorFallback;
  }, [onErrorFallback]);

  const stopListening = useCallback((abort = false) => {
    wantListeningRef.current = false;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        if (abort) rec.abort();
        else rec.stop();
      } catch {
        // Ignore stop errors if recognition already ended
      }
    }
    setListening(false);
    setInterimText('');
  }, []);

  useEffect(() => {
    return () => {
      stopListening(true);
    };
  }, [stopListening]);

  const startListening = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setError('Browser ini belum mendukung Web Speech API. Gunakan Chrome di Android/Desktop, atau gunakan Mode Ketik / Contoh Ucapan.');
      onFallbackRef.current?.();
      return false;
    }
    if (!window.isSecureContext) {
      setError('Mikrofon browser hanya aktif di URL HTTPS atau localhost. Buka lewat link HTTPS (Vercel/GitHub Pages) atau gunakan Mode Ketik.');
      onFallbackRef.current?.();
      return false;
    }

    stopListening(true);
    setError('');
    setInterimText('');
    processedIndexRef.current = 0;

    const rec = new Ctor();
    rec.lang = 'id-ID';
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      wantListeningRef.current = true;
      setListening(true);
    };

    rec.onresult = (event) => {
      let interimBuffer = '';
      for (let i = processedIndexRef.current; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript?.trim() || '';
        if (result.isFinal) {
          processedIndexRef.current = i + 1;
          if (transcript) {
            onFinalRef.current?.(transcript);
          }
        } else if (transcript) {
          interimBuffer += (interimBuffer ? ' ' : '') + transcript;
        }
      }
      setInterimText(interimBuffer);
    };

    rec.onerror = (event) => {
      const code = event?.error;
      if (code === 'aborted') {
        setListening(false);
        setInterimText('');
        return;
      }
      wantListeningRef.current = false;
      setError(mapSpeechError(code));
      setListening(false);
      setInterimText('');
      if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
        onFallbackRef.current?.();
      }
    };

    rec.onend = () => {
      if (recognitionRef.current === rec) {
        recognitionRef.current = null;
      }
      wantListeningRef.current = false;
      setListening(false);
      setInterimText('');
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      return true;
    } catch {
      recognitionRef.current = null;
      setError('Tidak bisa memulai mikrofon saat ini. Pastikan tidak dipakai aplikasi lain atau gunakan Mode Ketik.');
      setListening(false);
      return false;
    }
  }, [stopListening]);

  const clearError = useCallback(() => setError(''), []);

  return {
    supported,
    isSecure,
    listening,
    interimText,
    error,
    startListening,
    stopListening,
    clearError,
  };
}
