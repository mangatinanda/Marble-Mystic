import { applyMove, getBoard, type State } from './board';
import { solve } from './solver';

export interface HintRequest {
  boardId: string;
  start: number[];
  /** Moves played so far, as indices into board.moves. */
  moves: number[];
  target: number;
  /** The puzzle's known solution, used as a fast path. */
  solution: number[];
}

export type HintAnswer =
  /** Play this move. `onTarget` is false when three stars are no longer reachable. */
  | { kind: 'move'; move: number; onTarget: boolean }
  /** No way down to one marble from here; `rewindTo` moves is the latest winnable point. */
  | { kind: 'dead'; rewindTo: number; certain: boolean };

const key = (s: State) => String.fromCharCode(...s);

export function computeHint(req: HintRequest, budgetMs = 1200): HintAnswer {
  const board = getBoard(req.boardId);
  const states: State[] = [Uint8Array.from(req.start)];
  for (const i of req.moves) states.push(applyMove(states[states.length - 1], board.moves[i]));

  const known = new Map<string, number>();
  let s = states[0];
  for (const i of req.solution) {
    known.set(key(s), i);
    s = applyMove(s, board.moves[i]);
  }

  const current = states[states.length - 1];
  const onPath = known.get(key(current));
  if (onPath !== undefined) return { kind: 'move', move: onPath, onTarget: true };

  let certain = true;
  const toTarget = solve(board, current, { target: req.target, timeMs: budgetMs });
  if (toTarget.status === 'solved') return { kind: 'move', move: toTarget.moves[0], onTarget: true };
  if (toTarget.status === 'timeout') certain = false;

  // Searches for "any hole" share one memo: every position here is from the same game.
  const memo = new Set<number>();
  const toAny = solve(board, current, { timeMs: budgetMs, memo });
  if (toAny.status === 'solved') return { kind: 'move', move: toAny.moves[0], onTarget: false };
  if (toAny.status === 'timeout') certain = false;

  // Once a game is lost it stays lost, so the last winnable point can be found by bisection.
  // A search that runs out of time counts as lost, which can only rewind further than needed.
  const winnable = (n: number) =>
    known.has(key(states[n])) || solve(board, states[n], { timeMs: budgetMs / 3, memo }).status === 'solved';
  let lo = 0;
  let hi = states.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (winnable(mid)) lo = mid;
    else hi = mid;
  }
  return { kind: 'dead', rewindTo: lo, certain };
}
