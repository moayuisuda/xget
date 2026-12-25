import { afterEach, describe, expect, it, vi } from 'vitest';

import worker from '../../src/index.js';

const context = { waitUntil() {}, passThroughOnException() {} };
const revision = 'a'.repeat(40);

describe('Retired HandRef asset routes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    ['GET', `moayuisuda/handref-assets/raw/${revision}/site/assets/three-x.js`],
    ['GET', 'moayuisuda/handref-assets/raw/main/models/hand_landmarker.task.gzip?v=2'],
    ['HEAD', 'Moayuisuda/HandRef-Assets/raw/main/site/models/legs.glb'],
    ['GET', 'moayuisuda/handref%2Dassets/raw/main/mediapipe/1.5.0/vision_wasm_internal.js.gzip'],
    ['OPTIONS', 'moayuisuda/handref-assets/raw/main/site/assets/mediapipe-y.js']
  ])('returns Gone before cache or upstream for %s %s', async (method, path) => {
    const match = vi.fn().mockResolvedValue(new Response('old asset'));
    vi.stubGlobal('caches', { default: { match } });
    const upstream = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('asset'));
    const request = new Request(`https://example.com/gh/${path}`, {
      method,
      headers: { Origin: 'https://example.org', 'Access-Control-Request-Method': 'GET' }
    });
    const response = await worker.fetch(request, {}, context);
    expect(response.status).toBe(410);
    expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false);
    expect(match).not.toHaveBeenCalled();
    expect(upstream).not.toHaveBeenCalled();
  });

  it.each(['another/handref-assets', 'moayuisuda/handref-assets-demo', 'moayuisuda/handref'])(
    'keeps proxying %s',
    async repo => {
      vi.stubGlobal('caches', { default: { match: vi.fn(), put: vi.fn() } });
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('other file'));
      const request = new Request(`https://example.com/gh/${repo}/raw/main/README.md`);
      const response = await worker.fetch(request, {}, context);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('other file');
    }
  );
});
