/// <reference lib="webworker" />
import { computeHint, type HintRequest } from './game/hint';

self.onmessage = (e: MessageEvent<{ id: number; req: HintRequest }>) => {
  const { id, req } = e.data;
  self.postMessage({ id, answer: computeHint(req) });
};
