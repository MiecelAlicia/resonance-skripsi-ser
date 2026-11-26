export default function Waveform({ peaks, progress = 0, illustrative = false }: { peaks: number[]; progress?: number; illustrative?: boolean }) {
  const values = peaks.length ? peaks : Array.from({ length: 84 }, (_, i) => (0.1 + Math.abs(Math.sin(i * 1.71) * Math.cos(i * 0.24)) * 0.85) * (0.4 + Math.sin(i / 84 * Math.PI) * 0.6));
  return <svg className={`waveform ${illustrative ? 'illustrative-wave' : ''}`} viewBox="0 0 504 78" preserveAspectRatio="none" role="img" aria-label={illustrative ? 'Illustrative sound pattern, not a real recording' : 'Waveform of the selected recording'}>
    {values.map((value, i) => <rect key={i} x={i * 6} y={39 - Math.max(3, value * 32)} width="2.5" height={Math.max(6, value * 64)} rx="1.25" className={i / values.length <= progress ? 'wave-played' : ''} />)}
  </svg>;
}
