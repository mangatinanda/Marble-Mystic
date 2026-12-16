import type { Board, State } from './board';
import { makeRng, shuffle } from './rng';

export interface SolveOptions {
  /** Hole the last marble must end on; omit to accept any hole. */
  target?: number | null;
  /** Give up after this many positions. */
  maxNodes?: number;
  /** Give up after this many milliseconds. */
  timeMs?: number;
  /**
   * Dead positions found by earlier searches with the same board and target.
   * Passing one in lets a series of related searches build on each other.
   */
  memo?: Set<number>;
}

export interface SolveResult {
  status: 'solved' | 'unsolvable' | 'timeout';
  /** Indices into board.moves, in playing order. */
  moves: number[];
  nodes: number;
}

const HI = 2 ** 30;

/**
 * Depth-first search with a memo of dead positions. Search order matters a lot
 * in this game, so the search restarts with a new move order when a pass runs
 * long; dead positions carry over, which keeps restarts cheap.
 */
export function solve(board: Board, state: State, opts: SolveOptions = {}): SolveResult {
  const { maskLo, maskHi, needLo, needHi } = board;
  const target = opts.target ?? -1;
  const maxNodes = opts.maxNodes ?? 3_000_000;
  const deadline = opts.timeMs ? performance.now() + opts.timeMs : Infinity;

  let lo0 = 0;
  let hi0 = 0;
  let pegs0 = 0;
  for (let i = 0; i < state.length; i++) {
    if (!state[i]) continue;
    pegs0++;
    if (i < 30) lo0 |= 1 << i;
    else hi0 |= 1 << (i - 30);
  }
  const targetLo = target >= 0 && target < 30 ? 1 << target : 0;
  const targetHi = target >= 30 ? 1 << (target - 30) : 0;

  const dead = opts.memo ?? new Set<number>();
  const path: number[] = [];
  let nodes = 0;
  let passLimit = 0;
  let aborted = false;
  let order: number[] = [];

  const dfs = (lo: number, hi: number, pegs: number): boolean => {
    if (pegs === 1) return target < 0 || (lo & targetLo) !== 0 || (hi & targetHi) !== 0;
    nodes++;
    if (nodes > passLimit || ((nodes & 2047) === 0 && performance.now() > deadline)) {
      aborted = true;
      return false;
    }
    const key = hi * HI + lo;
    if (dead.has(key)) return false;
    for (let k = 0; k < order.length; k++) {
      const i = order[k];
      if ((lo & maskLo[i]) === needLo[i] && (hi & maskHi[i]) === needHi[i]) {
        if (dfs(lo ^ maskLo[i], hi ^ maskHi[i], pegs - 1)) {
          path.push(i);
          return true;
        }
        if (aborted) return false;
      }
    }
    dead.add(key);
    return false;
  };

  if (pegs0 === 0) return { status: 'unsolvable', moves: [], nodes: 0 };

  const rng = makeRng(`solver-${board.id}`);
  let budget = 20_000;
  for (let pass = 0; ; pass++) {
    order = board.moves.map((_, i) => i);
    if (pass > 0) shuffle(rng, order);
    aborted = false;
    passLimit = Math.min(nodes + budget, maxNodes);
    if (dfs(lo0, hi0, pegs0)) return { status: 'solved', moves: path.reverse(), nodes };
    if (!aborted) return { status: 'unsolvable', moves: [], nodes };
    if (nodes >= maxNodes || performance.now() > deadline) return { status: 'timeout', moves: [], nodes };
    budget = Math.floor(budget * 1.6);
  }
}
