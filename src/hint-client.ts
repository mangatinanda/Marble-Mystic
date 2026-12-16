import { computeHint, type HintAnswer, type HintRequest } from './game/hint';

let worker: Worker | null = null;
let broken = false;
let nextId = 1;
const waiting = new Map<number, { resolve: (a: HintAnswer) => void; req: HintRequest }>();

function fallBack() {
  broken = true;
  worker?.terminate();
  worker = null;
  for (const { resolve, req } of waiting.values()) resolve(computeHint(req, 400));
  waiting.clear();
}

/** Asks the solver for the next move. Runs off the main thread when it can. */
export function requestHint(req: HintRequest): Promise<HintAnswer> {
  if (broken || typeof Worker === 'undefined') return Promise.resolve(computeHint(req, 400));
  if (!worker) {
    try {
      worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<{ id: number; answer: HintAnswer }>) => {
        const entry = waiting.get(e.data.id);
        waiting.delete(e.data.id);
        entry?.resolve(e.data.answer);
      };
      worker.onerror = fallBack;
    } catch {
      broken = true;
      return Promise.resolve(computeHint(req, 400));
    }
  }
  return new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, { resolve, req });
    worker!.postMessage({ id, req });
  });
}
