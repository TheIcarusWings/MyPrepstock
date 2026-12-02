// SPDX-License-Identifier: GPL-3.0-only
// The reading life cycle with a mock engine (ADR-0009 Risks): one engine at a time, terminated
// after every reading, a 15 s limit that ends as "timeout", and cancellation.
import { describe, expect, it, vi } from 'vitest';
import type { OcrPage } from '../../domain/labelRead';
import { createReaderCore, READ_TIMEOUT_MS, type OcrEngine } from './reader';
import type { ReaderImage } from './types';

const PAGE: OcrPage = { width: 10, height: 10, lines: [] };
const image = {} as ReaderImage;

interface Mock extends OcrEngine {
  terminated: number;
  finish(page?: OcrPage): void;
  fail(): void;
}

function mockEngine(): Mock {
  let resolve: (p: OcrPage) => void = () => undefined;
  let reject: (e: unknown) => void = () => undefined;
  const engine: Mock = {
    terminated: 0,
    recognize: () =>
      new Promise<OcrPage>((res, rej) => {
        resolve = res;
        reject = rej;
      }),
    async terminate() {
      engine.terminated += 1;
    },
    finish: (page = PAGE) => resolve(page),
    fail: () => reject(new Error('boom')),
  };
  return engine;
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createReaderCore', () => {
  it('reads and terminates the engine afterwards', async () => {
    const engine = mockEngine();
    const core = createReaderCore({ kind: 'wasm', createEngine: async () => engine });
    const reading = core.read(image, ['eng']);
    await tick();
    expect(core.busy).toBe(true);
    engine.finish();
    await expect(reading).resolves.toEqual({ ok: true, page: PAGE, engine: 'wasm' });
    expect(engine.terminated).toBe(1);
    expect(core.busy).toBe(false);
  });

  it('passes the languages to the engine it starts', async () => {
    const engine = mockEngine();
    const createEngine = vi.fn(async () => engine);
    const core = createReaderCore({ kind: 'wasm', createEngine });
    const reading = core.read(image, ['por', 'eng']);
    await tick();
    engine.finish();
    await reading;
    expect(createEngine).toHaveBeenCalledWith(['por', 'eng']);
  });

  it('ends at 15 s as a timeout and terminates the worker', async () => {
    vi.useFakeTimers();
    try {
      const engine = mockEngine();
      const core = createReaderCore({ kind: 'wasm', createEngine: async () => engine });
      const reading = core.read(image, ['eng']);
      await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS - 1);
      expect(engine.terminated).toBe(0);
      await vi.advanceTimersByTimeAsync(1);
      await expect(reading).resolves.toEqual({ ok: false, error: 'timeout' });
      expect(engine.terminated).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a timeout while the engine is still starting ends that engine when it arrives', async () => {
    vi.useFakeTimers();
    try {
      const engine = mockEngine();
      let arrive: (e: OcrEngine) => void = () => undefined;
      const core = createReaderCore({ kind: 'wasm', createEngine: () => new Promise<OcrEngine>((r) => (arrive = r)) });
      const reading = core.read(image, ['eng']);
      await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS);
      arrive(engine);
      await expect(reading).resolves.toEqual({ ok: false, error: 'timeout' });
      await vi.advanceTimersByTimeAsync(0);
      expect(engine.terminated).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('the 15 s limit holds while the engine is still starting; the next reading waits for it to end', async () => {
    vi.useFakeTimers();
    try {
      const slow = mockEngine();
      const next = mockEngine();
      let arrive: (e: OcrEngine) => void = () => undefined;
      let started = 0;
      const core = createReaderCore({
        kind: 'wasm',
        createEngine: () => {
          started += 1;
          return started === 1 ? new Promise<OcrEngine>((r) => (arrive = r)) : Promise.resolve(next);
        },
      });
      let outcome: unknown = null;
      void core.read(image, ['eng']).then((o) => (outcome = o));
      await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS);
      // The slow engine has not arrived: the reading has ended all the same.
      expect(outcome).toEqual({ ok: false, error: 'timeout' });
      expect(core.busy).toBe(true);
      const second = core.read(image, ['eng']);
      await vi.advanceTimersByTimeAsync(0);
      expect(started).toBe(1);
      arrive(slow);
      await vi.advanceTimersByTimeAsync(0);
      expect(slow.terminated).toBe(1);
      expect(started).toBe(2);
      next.finish();
      await expect(second).resolves.toMatchObject({ ok: true });
      await vi.advanceTimersByTimeAsync(0);
      expect(core.busy).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a reading waiting for the engine before it can be cancelled and starts no engine', async () => {
    let started = 0;
    const core = createReaderCore({
      kind: 'wasm',
      createEngine: () => {
        started += 1;
        return new Promise<OcrEngine>(() => undefined);
      },
    });
    const first = new AbortController();
    const a = core.read(image, ['eng'], first.signal);
    await tick();
    first.abort();
    await expect(a).resolves.toEqual({ ok: false, error: 'cancelled' });
    const stop = new AbortController();
    const b = core.read(image, ['eng'], stop.signal);
    await tick();
    stop.abort();
    await expect(b).resolves.toEqual({ ok: false, error: 'cancelled' });
    expect(started).toBe(1);
  });

  it('one engine at a time: a new reading cancels the one before and waits for its worker to end', async () => {
    const first = mockEngine();
    const second = mockEngine();
    const engines = [first, second];
    const alive: number[] = [];
    let live = 0;
    const core = createReaderCore({
      kind: 'wasm',
      createEngine: async () => {
        live += 1;
        alive.push(live);
        const e = engines.shift() as Mock;
        const end = e.terminate;
        e.terminate = async () => {
          live -= 1;
          await end();
        };
        return e;
      },
    });
    const a = core.read(image, ['eng']);
    await tick();
    const b = core.read(image, ['eng']);
    await expect(a).resolves.toEqual({ ok: false, error: 'cancelled' });
    await tick();
    second.finish();
    await expect(b).resolves.toMatchObject({ ok: true });
    expect(first.terminated).toBe(1);
    expect(second.terminated).toBe(1);
    expect(Math.max(...alive)).toBe(1);
  });

  it('cancel from the caller', async () => {
    const engine = mockEngine();
    const core = createReaderCore({ kind: 'wasm', createEngine: async () => engine });
    const stop = new AbortController();
    const reading = core.read(image, ['eng'], stop.signal);
    await tick();
    stop.abort();
    await expect(reading).resolves.toEqual({ ok: false, error: 'cancelled' });
    expect(engine.terminated).toBe(1);
  });

  it('an engine failure is engineFailed, and the worker still ends', async () => {
    const engine = mockEngine();
    const core = createReaderCore({ kind: 'wasm', createEngine: async () => engine });
    const reading = core.read(image, ['eng']);
    await tick();
    engine.fail();
    await expect(reading).resolves.toEqual({ ok: false, error: 'engineFailed' });
    expect(engine.terminated).toBe(1);
  });

  it('an engine that cannot start is engineFailed', async () => {
    const core = createReaderCore({ kind: 'wasm', createEngine: async () => Promise.reject(new Error('no wasm')) });
    await expect(core.read(image, ['eng'])).resolves.toEqual({ ok: false, error: 'engineFailed' });
  });
});
