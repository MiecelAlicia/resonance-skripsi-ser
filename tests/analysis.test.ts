import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeAudio, createDemoSource } from '../src/services/analysis.ts';

test('results are deterministic, explicitly simulated, and have the agreed four scores', async () => {
  const source = createDemoSource();
  const result = await analyzeAudio(source, { delayMs: 0 });
  assert.equal(result.simulated, true);
  assert.equal(result.label, 'Happy');
  assert.deepEqual(result.scores, { Neutral: 0.18, Happy: 0.68, Sad: 0.09, Angry: 0.05 });
  assert.ok(Math.abs(Object.values(result.scores).reduce((sum, value) => sum + value, 0) - 1) < 1e-9);
  assert.equal(source.url, null, 'a workflow example must not pretend to have playable audio');
  assert.equal(result.duration_seconds, null, 'a workflow example must not invent a duration');
});

test('cancelling a pending request prevents a stale successful result', async () => {
  const controller = new AbortController();
  const request = analyzeAudio(createDemoSource(), { signal: controller.signal, delayMs: 100 });
  controller.abort();
  await assert.rejects(request, { name: 'AbortError' });
});

test('a request that was already cancelled also rejects', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(analyzeAudio(createDemoSource(), { signal: controller.signal, delayMs: 0 }), { name: 'AbortError' });
});

test('a failed analysis preserves its input and can be retried', async () => {
  const source = { ...createDemoSource(), duration: 6.25, name: 'test.wav' };
  await assert.rejects(analyzeAudio(source, { forceError: true, delayMs: 0 }), /simulated processing failure/);
  const retry = await analyzeAudio(source, { delayMs: 0 });
  assert.equal(source.duration, 6.25);
  assert.equal(retry.duration_seconds, 6.25);
  assert.equal(retry.label, 'Happy');
});

test('live adapter transmits the WAV and displays non-Happy model predictions', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, 'https://example.test/predict');
      assert.equal(init?.method, 'POST');
      const file = (init?.body as FormData).get('file') as File;
      assert.equal(file.name, 'sample.wav');
      assert.equal(file.type, 'audio/wav');
      return Response.json({ label: 'Sad', scores: { Neutral: .1, Happy: .1, Sad: .7, Angry: .1 }, duration_seconds: 1, model_version: 'test', simulated: false });
    };
    const result = await analyzeAudio({ kind: 'upload', name: 'sample.wav', blob: new Blob(['wav'], { type: 'audio/wav' }), duration: 1, url: null, peaks: [] }, { apiUrl: 'https://example.test' });
    assert.equal(result.label, 'Sad');
    assert.equal(result.simulated, false);
  } finally { globalThis.fetch = original; }
});

test('invalid model scores and labels are rejected', async () => {
  const { validateResult } = await import('../src/services/analysis.ts');
  const valid = { label: 'Sad', scores: { Neutral: .1, Happy: .1, Sad: .7, Angry: .1 }, duration_seconds: 1, model_version: 'test', simulated: false };
  assert.throws(() => validateResult({ ...valid, label: 'Happy' }));
  assert.throws(() => validateResult({ ...valid, scores: { ...valid.scores, Angry: 2 } }));
  assert.throws(() => validateResult({ ...valid, scores: { Neutral: .3 } }));
});
