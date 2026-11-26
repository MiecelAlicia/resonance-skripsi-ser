import { EMOTIONS, type AnalysisResult, type AudioSource } from '../types.ts';

type Options = { signal?: AbortSignal; forceError?: boolean; delayMs?: number; apiUrl?: string };
export const API_URL = (import.meta.env?.VITE_API_URL ?? '').trim().replace(/\/+$/, '');
export const SHOW_PROTOTYPE_CONTROLS = import.meta.env?.DEV || import.meta.env?.VITE_SHOW_PROTOTYPE_CONTROLS === 'true';

export function validateResult(value: unknown): AnalysisResult {
  if (!value || typeof value !== 'object') throw new Error('Invalid prediction received from the server.');
  const r = value as AnalysisResult;
  if (!EMOTIONS.includes(r.label) || !r.scores || Object.keys(r.scores).length !== EMOTIONS.length ||
      EMOTIONS.some(e => !Number.isFinite(r.scores[e]) || r.scores[e] < 0 || r.scores[e] > 1) ||
      Math.abs(EMOTIONS.reduce((sum, e) => sum + r.scores[e], 0) - 1) > 0.001 ||
      EMOTIONS.some(e => r.scores[e] > r.scores[r.label]) ||
      typeof r.simulated !== 'boolean' || typeof r.model_version !== 'string' || !r.model_version.trim() ||
      !(r.duration_seconds === null || (Number.isFinite(r.duration_seconds) && r.duration_seconds > 0))) {
    throw new Error('The server returned an invalid emotion prediction. Please contact the research team.');
  }
  return r;
}

export async function analyzeAudio(audio: AudioSource, options: Options = {}): Promise<AnalysisResult> {
  const apiUrl = options.apiUrl ?? API_URL;
  if (apiUrl && audio.kind !== 'demo' && !options.forceError) {
    if (!audio.blob) throw new Error('No audio file is available.');
    const data = new FormData();
    data.append('file', audio.blob, audio.name);
    let response: Response;
    try { response = await fetch(apiUrl + '/predict', { method: 'POST', body: data, signal: options.signal }); }
    catch (error) {
      if (options.signal?.aborted) throw error;
      throw new Error('Cannot reach the analysis server. Check your connection and try again.');
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(typeof body?.detail === 'string' ? body.detail : 'Analysis failed. Please try again.');
    }
    return validateResult(await response.json());
  }
  return new Promise((resolve, reject) => {
    const signal = options.signal;
    const abort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      reject(new DOMException('Analysis cancelled', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      if (options.forceError) {
        reject(new Error('This is a simulated processing failure. Your audio is still available. Try the analysis again.'));
        return;
      }
      resolve({ label: 'Happy', scores: { Neutral: 0.18, Happy: 0.68, Sad: 0.09, Angry: 0.05 },
        duration_seconds: audio.duration, model_version: 'demo-v1', simulated: true });
    }, options.delayMs ?? 1800);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });
}
export function createDemoSource(): AudioSource {
  return { kind: 'demo', name: 'Workflow example', duration: null, url: null, peaks: [] };
}
