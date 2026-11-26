export const EMOTIONS = ['Neutral', 'Happy', 'Sad', 'Angry'] as const;
export type Emotion = typeof EMOTIONS[number];
export type Phase = 'empty' | 'ready' | 'processing' | 'success' | 'error';
export type AudioSource = {
  kind: 'upload' | 'recording' | 'demo';
  name: string;
  duration: number | null;
  url: string | null;
  blob?: Blob;
  peaks: number[];
};
export type AnalysisResult = {
  label: Emotion;
  scores: Record<Emotion, number>;
  duration_seconds: number | null;
  model_version: string;
  simulated: boolean;
};
