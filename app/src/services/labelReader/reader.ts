// SPDX-License-Identifier: GPL-3.0-only
// The life cycle of one reading (ADR-0009 Risks: memory on low-end Android): one engine at a time
// (a new reading cancels the one before it and waits for its worker to end), the engine terminated
// after every reading whatever the result, and a 15 s limit that ends in "could not read". The
// engine itself is a port, so this is tested with a mock (reader.test.ts).
import type { OcrPage } from '../../domain/labelRead';
import type { OcrLang, ReadError, ReaderImage, ReadOutcome } from './types';

export interface OcrEngine {
  recognize(image: ReaderImage, langs: readonly OcrLang[]): Promise<OcrPage>;
  terminate(): Promise<void>;
}

export interface ReaderCoreOptions {
  /** Starts an engine (a worker) loaded with `langs`. */
  createEngine(langs: readonly OcrLang[]): Promise<OcrEngine>;
  /** Which engine this is, reported with each page. */
  kind: 'vision' | 'wasm';
  /** 15 s by default (§4.2: after 10 s typing is offered; at 15 s the reading ends). */
  timeoutMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export const READ_TIMEOUT_MS = 15_000;

class Stop extends Error {
  constructor(readonly error: ReadError) {
    super(error);
  }
}

/** Resolves with `promise`, or rejects as soon as `signal` aborts. */
function until<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => {
        signal.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener('abort', onAbort);
        reject(e);
      },
    );
  });
}

export interface ReaderCore {
  read(image: ReaderImage, langs: readonly OcrLang[], signal?: AbortSignal): Promise<ReadOutcome>;
  /** True while an engine is alive (tests). */
  readonly busy: boolean;
}

export function createReaderCore(options: ReaderCoreOptions): ReaderCore {
  const timeoutMs = options.timeoutMs ?? READ_TIMEOUT_MS;
  const setTimer = options.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let current: { stop: AbortController; finished: Promise<void> } | null = null;

  /**
   * The outcome, and `ended`: the engine terminated. An engine still starting when the reading
   * stopped (15 s, cancel) cannot be ended yet, so the outcome does not wait for it: `ended`
   * resolves once it exists and has been terminated, and the next reading waits for that.
   */
  async function run(image: ReaderImage, langs: readonly OcrLang[], stop: AbortController): Promise<{ outcome: ReadOutcome; ended: Promise<void> }> {
    let engine: OcrEngine | null = null;
    let starting: Promise<OcrEngine>;
    try {
      starting = options.createEngine(langs);
    } catch {
      return { outcome: { ok: false, error: 'engineFailed' }, ended: Promise.resolve() };
    }
    let outcome: ReadOutcome;
    try {
      engine = await until(starting, stop.signal);
      const page = await until(engine.recognize(image, langs), stop.signal);
      outcome = { ok: true, page, engine: options.kind };
    } catch (e) {
      outcome = { ok: false, error: e instanceof Stop ? e.error : 'engineFailed' };
    }
    const end = (e: OcrEngine | null) => e?.terminate().catch(() => undefined);
    const ended = engine ? Promise.resolve(end(engine)) : starting.then(end, () => undefined);
    return { outcome, ended: ended.then(() => undefined) };
  }

  return {
    get busy() {
      return current !== null;
    },
    async read(image, langs, signal) {
      // One engine at a time: the reading before this one is cancelled and its worker ended first.
      if (signal?.aborted) return { ok: false, error: 'cancelled' };
      const stop = new AbortController();
      const onCancel = () => stop.abort(new Stop('cancelled'));
      signal?.addEventListener('abort', onCancel, { once: true });
      // The wait for the engine before this one counts toward the limit and can be cancelled too.
      const timer = setTimer(() => stop.abort(new Stop('timeout')), timeoutMs);
      try {
        while (current) {
          current.stop.abort(new Stop('cancelled'));
          await until(current.finished, stop.signal);
        }
      } catch (e) {
        clearTimer(timer);
        signal?.removeEventListener('abort', onCancel);
        return { ok: false, error: e instanceof Stop ? e.error : 'engineFailed' };
      }
      let resolveFinished: () => void = () => undefined;
      const entry = { stop, finished: new Promise<void>((r) => (resolveFinished = r)) };
      current = entry;
      const done = () => {
        if (current === entry) current = null;
        resolveFinished();
      };
      let ended: Promise<void> = Promise.resolve();
      try {
        const result = await run(image, langs, stop);
        ended = result.ended;
        // A reading that ran to its end has its engine terminated before the result is returned.
        if (result.outcome.ok || result.outcome.error === 'engineFailed') await ended;
        return result.outcome;
      } finally {
        clearTimer(timer);
        signal?.removeEventListener('abort', onCancel);
        void ended.then(done, done);
      }
    },
  };
}
