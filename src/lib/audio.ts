import type { AudioSource } from '../types';
import { encodePcmWav } from './wav';

const configuredLimit = Number(import.meta.env.VITE_MAX_AUDIO_BYTES || 25 * 1024 * 1024);
export const MAX_AUDIO_BYTES = Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 25 * 1024 * 1024;

export function formatTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '—';
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Decode locally; the audio never leaves the browser. */
export async function prepareAudio(blob: Blob, name: string, kind: 'upload' | 'recording', _fallbackDuration?: number): Promise<AudioSource> {
  if (blob.size > MAX_AUDIO_BYTES) throw new Error('Audio exceeds the configured upload size limit.');
  if (!blob.size) throw new Error('This audio file is empty. Choose a WAV recording with sound.');
  const buffer = await blob.arrayBuffer();
  if (kind === 'upload') {
    const header = new Uint8Array(buffer, 0, Math.min(12, buffer.byteLength));
    const text = String.fromCharCode(...header);
    if (!/\.wav$/i.test(name) || !text.startsWith('RIFF') || text.slice(8, 12) !== 'WAVE') {
      throw new Error('This file is not a supported WAV recording. Choose a .wav file and try again.');
    }
  }
  let duration: number | null = null;
  let peaks: number[] = [];
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(buffer);
    duration = decoded.duration;
    blob = encodePcmWav(Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i)), decoded.sampleRate);
    name = name.replace(/\.[^.]+$/, '') + '.wav';
    const samples = decoded.getChannelData(0);
    const binSize = Math.max(1, Math.floor(samples.length / 84));
    peaks = Array.from({ length: 84 }, (_, index) => {
      let peak = 0;
      const end = Math.min(samples.length, (index + 1) * binSize);
      for (let i = index * binSize; i < end; i += Math.max(1, Math.floor(binSize / 100))) peak = Math.max(peak, Math.abs(samples[i]));
      return peak;
    });
    const max = Math.max(...peaks, 0.001);
    peaks = peaks.map(peak => peak / max);
  } catch {
    if (kind === 'upload') throw new Error('This WAV file could not be read. Try another recording or export it as a standard PCM WAV.');
    throw new Error('This browser could not convert the recording to WAV. Try recording again or upload a WAV file.');
  } finally {
    await context.close();
  }
  if (blob.size > MAX_AUDIO_BYTES) throw new Error('Converted WAV exceeds the configured upload size limit. Choose a shorter recording.');
  return { kind, name, duration, peaks, blob, url: URL.createObjectURL(blob) };
}
