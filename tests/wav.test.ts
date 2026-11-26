import test from 'node:test';
import assert from 'node:assert/strict';
import { encodePcmWav } from '../src/lib/wav.ts';

test('PCM WAV encodes sample rate, 16 bit, interleaved channels, and clipping', async () => {
  const blob = encodePcmWav([Float32Array.of(-1, 2), Float32Array.of(0, 0.5)], 48000);
  const bytes = await blob.arrayBuffer();
  const view = new DataView(bytes);
  assert.equal(blob.type, 'audio/wav');
  assert.equal(new TextDecoder().decode(bytes.slice(0, 4)), 'RIFF');
  assert.equal(new TextDecoder().decode(bytes.slice(8, 12)), 'WAVE');
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), 48000);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), 8);
  assert.deepEqual([44, 46, 48, 50].map(i => view.getInt16(i, true)), [-32768, 0, 32767, 16384]);
});
