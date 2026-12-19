import { afterEach, describe, expect, it, vi } from 'vitest';

import worker from '../../src/index.js';

const revision = 'a'.repeat(40);
const root = `https://example.com/gh/moayuisuda/handref-assets/raw/${revision}/site`;
const context = { waitUntil() {}, passThroughOnException() {} };

describe('HandRef assets', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    ['assets/three-x.js', 'text/plain; charset=utf-8', 'text/javascript'],
    ['assets/mediapipe-y.js', 'application/octet-stream', 'text/javascript'],
    ['assets/geist.woff2', 'application/octet-stream', 'font/woff2'],
    ['models/legs.glb', 'application/octet-stream', 'model/gltf-binary'],
    ['models/selftest-hand.jpg', 'image/jpeg', 'image/jpeg'],
    ['favicon.png', 'image/png', 'image/png']
  ])('caches the MIME type and enables CORS for %s', async (file, upstream, expected) => {
    const put = vi.fn();
    vi.stubGlobal('caches', { default: { match: vi.fn(), put } });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('asset', { headers: { 'Content-Type': upstream } })
    );
    const request = new Request(`${root}/${file}`, { headers: { Origin: 'https://handref.top' } });
    const result = await worker.fetch(request, {}, context);
    expect(result.headers.get('Access-Control-Allow-Origin')).toBe('*');
    for (const response of [result, put.mock.calls[0][1]]) {
      expect(response.headers.get('Content-Type').split(';')[0]).toBe(expected);
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(response.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    }
  });

  it('keeps credentials private and does not upgrade unrelated scripts', async () => {
    const put = vi.fn();
    vi.stubGlobal('caches', { default: { match: vi.fn(), put } });
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('text'));
    const request = new Request(`${root}/assets/three-x.js`, { headers: { Cookie: 'test=1' } });
    const result = await worker.fetch(request, {}, context);
    expect(result.headers.get('Cache-Control')).toBe('private, no-store');
    expect(put).not.toHaveBeenCalled();
    const other = await worker.fetch(new Request(`${root}/assets/index.js`), {}, context);
    expect(other.headers.get('Content-Type')).toContain('text/plain');
  });

  it.each([
    [root.replace(revision, 'main'), 'text/plain', 200],
    [root.replace('moayuisuda', 'another'), 'text/plain', 200],
    [root.replace('/site', '/other'), 'text/plain', 200],
    [root, 'text/html', 200],
    [root, 'text/plain', 404]
  ])('leaves other responses unchanged %s %s %s', async (base, type, status) => {
    vi.stubGlobal('caches', { default: { match: vi.fn(), put: vi.fn() } });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('other', { status, headers: { 'Content-Type': type } })
    );
    const result = await worker.fetch(new Request(`${base}/assets/three-x.js`), {}, context);
    expect(result.headers.get('Content-Type')).not.toContain('javascript');
    expect(result.headers.get('Cache-Control')).not.toEqual(expect.stringContaining('immutable'));
  });
});
