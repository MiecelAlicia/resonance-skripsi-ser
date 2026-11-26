import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { AudioSource } from '../types';
import { formatTime } from '../lib/audio';
import Waveform from './Waveform';

export default function AudioPlayer({ source }: { source: AudioSource }) {
  const player = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(source.duration ?? 0);
  const [error, setError] = useState('');
  useEffect(() => { setPlaying(false); setCurrent(0); setDuration(source.duration ?? 0); setError(''); }, [source]);
  async function toggle() {
    if (!player.current) return;
    if (playing) player.current.pause();
    else {
      try { await player.current.play(); setError(''); }
      catch { setError('Playback is unavailable. Try a different audio format or recording.'); }
    }
  }
  if (!source.url) return null;
  return <div className="audio-player">
    <audio ref={player} src={source.url} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onTimeUpdate={() => setCurrent(player.current?.currentTime ?? 0)} onLoadedMetadata={() => { const value = player.current?.duration; if (value && Number.isFinite(value)) setDuration(value); }} onError={() => { setPlaying(false); setError('This browser cannot play this recording. Try another file.'); }} />
    <div className="player-wave-row"><button className="play-button" type="button" onClick={toggle} aria-label={playing ? 'Pause recording' : 'Play recording'}>{playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}</button>{source.peaks.length ? <Waveform peaks={source.peaks} progress={duration ? current / duration : 0} /> : <span className="zone-note">Audio ready for playback</span>}</div>
    <input className="seek-control" type="range" min="0" max={duration || 1} step="0.01" value={Math.min(current, duration || 1)} disabled={!duration} aria-label="Playback position" aria-valuetext={`${formatTime(current)} of ${formatTime(duration)}`} onChange={event => { const next = Number(event.target.value); if (player.current) player.current.currentTime = next; setCurrent(next); }} />
    <div className="player-times"><span>{formatTime(current)}</span><span>{formatTime(duration)}</span></div>
    {error && <p className="field-error" role="alert">{error}</p>}
  </div>;
}
