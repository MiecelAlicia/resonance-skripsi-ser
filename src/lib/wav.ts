/** Encode interleaved, little-endian 16-bit PCM WAV without changing channel count or sample rate. */
export function encodePcmWav(channels: Float32Array[], sampleRate: number): Blob {
  if (!channels.length || !channels[0].length || !Number.isInteger(sampleRate) || sampleRate <= 0 ||
      channels.some(c => c.length !== channels[0].length)) throw new Error('Invalid decoded audio.');
  const frames = channels[0].length;
  const align = channels.length * 2;
  const size = frames * align;
  const buffer = new ArrayBuffer(44 + size);
  const view = new DataView(buffer);
  const text = (offset: number, s: string) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + size, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * align, true); view.setUint16(32, align, true);
  view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, size, true);
  for (let i = 0; i < frames; i++) for (let c = 0; c < channels.length; c++) {
    const sample = Math.max(-1, Math.min(1, channels[c][i]));
    view.setInt16(44 + i * align + c * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}
