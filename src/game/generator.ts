import type { Board, Move, State } from './board';
import { isLegal } from './board';
import { makeRng, randInt, type Rng } from './rng';

export interface Generated {
  start: State;
  target: number;
  /** One way to solve it (not necessarily the shortest). */
  solution: Move[];
}

/**
 * Builds a puzzle by playing the game backwards: start from a single marble on
 * the target hole and "un-jump" until the board holds `pegs` marbles. Whatever
 * comes out is solvable by construction.
 */
function grow(board: Board, pegs: number, target: number, rng: Rng): Generated | null {
  const state = new Uint8Array(board.holes.length);
  state[target] = 1;
  const solution: Move[] = [];
  const candidates: Move[] = [];
  for (let count = 1; count < pegs; count++) {
    candidates.length = 0;
    for (const m of board.moves) {
      if (state[m.to] === 1 && state[m.from] === 0 && state[m.over] === 0) candidates.push(m);
    }
    if (candidates.length === 0) return null;
    const m = candidates[randInt(rng, candidates.length)];
    state[m.to] = 0;
    state[m.from] = 1;
    state[m.over] = 1;
    solution.push(m);
  }
  solution.reverse();
  return { start: state, target, solution };
}

function openingMoves(board: Board, state: State): number {
  let n = 0;
  for (const m of board.moves) if (isLegal(state, m)) n++;
  return n;
}

/**
 * Deterministic for a given (board, pegs, seed). Of several candidates it keeps
 * the one with the fewest opening moves, which reads as more deliberate.
 */
export function generate(board: Board, pegs: number, seed: string, target = board.center): Generated {
  const max = board.holes.length - 1;
  const want = Math.max(2, Math.min(pegs, max));
  const rng = makeRng(`${board.id}:${want}:${seed}`);
  let best: Generated | null = null;
  let bestScore = Infinity;
  let found = 0;
  for (let attempt = 0; attempt < 4000 && found < 6; attempt++) {
    const g = grow(board, want, target, rng);
    if (!g) continue;
    found++;
    const score = openingMoves(board, g.start);
    if (score < bestScore) {
      best = g;
      bestScore = score;
    }
  }
  if (!best) {
    if (want > 2) return generate(board, want - 1, seed, target);
    throw new Error(`Could not generate a puzzle on ${board.id}`);
  }
  return best;
}
