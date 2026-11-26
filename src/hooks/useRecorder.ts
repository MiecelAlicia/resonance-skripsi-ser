import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioSource } from '../types';
import { prepareAudio } from '../lib/audio';

export function useRecorder(onReady: (source: AudioSource) => void) {
  const [status, setStatus] = useState<'idle' | 'requesting' | 'recording' | 'preparing'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const epoch = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const release = useCallback(() => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
  }, []);
  const cancel = useCallback(() => {
    epoch.current += 1;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    recorderRef.current = null;
    release();
    setStatus('idle');
    setSeconds(0);
  }, [release]);
  useEffect(() => () => {
    epoch.current += 1;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    release();
  }, [release]);

  async function start() {
    if (status !== 'idle') return;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is unavailable in this browser. Upload a WAV file or try the demo example.');
      return;
    }
    const requestEpoch = ++epoch.current;
    setStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (requestEpoch !== epoch.current) { stream.getTracks().forEach(track => track.stop()); return; }
      streamRef.current = stream;
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      const startedAt = performance.now();
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => {
        if (requestEpoch !== epoch.current) return;
        cancel();
        setError('Recording was interrupted. Check your microphone and try again.');
      };
      recorder.onstop = async () => {
        const elapsed = Math.max(0.1, (performance.now() - startedAt) / 1000);
        stream.getTracks().forEach(track => track.stop());
        if (requestEpoch !== epoch.current) return;
        release();
        setStatus('preparing');
        const type = recorder.mimeType || chunks[0]?.type || 'audio/webm';
        const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        try {
          const source = await prepareAudio(new Blob(chunks, { type }), `Voice recording.${extension}`, 'recording', elapsed);
          if (requestEpoch === epoch.current) { setStatus('idle'); onReadyRef.current(source); }
          else if (source.url) URL.revokeObjectURL(source.url);
        } catch (caught) {
          if (requestEpoch === epoch.current) { setStatus('idle'); setError(caught instanceof Error ? caught.message : 'Recording could not be prepared. Please try again.'); }
        }
      };
      recorder.start(250);
      setSeconds(0);
      setStatus('recording');
      intervalRef.current = setInterval(() => setSeconds(Math.floor((performance.now() - startedAt) / 1000)), 250);
    } catch (caught) {
      if (requestEpoch !== epoch.current) return;
      release();
      setStatus('idle');
      const denied = caught instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(caught.name);
      setError(denied ? 'Microphone access was not granted. You can allow it in your browser settings, upload a WAV file, or try the demo.' : 'A microphone could not be started. Check that it is connected and not in use by another application.');
    }
  }
  function stop() { if (recorderRef.current?.state === 'recording') recorderRef.current.stop(); }
  return { status, seconds, error, start, stop, cancel, clearError: () => setError('') };
}
