/**
 * Board geometry and the rules of the game, with no DOM in sight.
 * A board is a set of holes on a grid; a state is one byte per hole (1 = marble).
 */
export interface Move {
  from: number;
  over: number;
  to: number;
}

export interface Board {
  id: string;
  name: string;
  rows: number;
  cols: number;
  /** Hole index to grid position. */
  holes: { r: number; c: number }[];
  /** Grid position (r * cols + c) to hole index, or -1 where there is no hole. */
  indexAt: Int16Array;
  /** Every jump the geometry allows, whatever the marbles are doing. */
  moves: Move[];
  movesFrom: number[][];
  center: number;
  /** Solver bitmasks: holes 0-29 live in `lo`, 30-59 in `hi`. */
  maskLo: Int32Array;
  maskHi: Int32Array;
  needLo: Int32Array;
  needHi: Int32Array;
}

export type State = Uint8Array;

const SHAPES: Record<string, { name: string; rows: string[] }> = {
  plus: {
    name: 'Grove',
    rows: ['.###.', '#####', '#####', '#####', '.###.'],
  },
  english: {
    name: 'English',
    rows: ['..###..', '..###..', '#######', '#######', '#######', '..###..', '..###..'],
  },
  european: {
    name: 'French',
    rows: ['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..'],
  },
  diamond: {
    name: 'Diamond',
    rows: [
      '....#....',
      '...###...',
      '..#####..',
      '.#######.',
      '#########',
      '.#######.',
      '..#####..',
      '...###...',
      '....#....',
    ],
  },
  wiegleb: {
    name: 'Cathedral',
    rows: [
      '...###...',
      '...###...',
      '...###...',
      '#########',
      '#########',
      '#########',
      '...###...',
      '...###...',
      '...###...',
    ],
  },
};

export const BOARD_IDS = Object.keys(SHAPES);

const cache = new Map<string, Board>();

export function getBoard(id: string): Board {
  let board = cache.get(id);
  if (!board) {
    const shape = SHAPES[id];
    if (!shape) throw new Error(`Unknown board "${id}"`);
    board = buildBoard(id, shape.name, shape.rows);
    cache.set(id, board);
  }
  return board;
}

const DIRS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

function bit(index: number): [number, number] {
  return index < 30 ? [1 << index, 0] : [0, 1 << (index - 30)];
}

export function buildBoard(id: string, name: string, shape: string[]): Board {
  const rows = shape.length;
  const cols = shape[0].length;
  const holes: { r: number; c: number }[] = [];
  const indexAt = new Int16Array(rows * cols).fill(-1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (shape[r][c] === '#') {
        indexAt[r * cols + c] = holes.length;
        holes.push({ r, c });
      }
    }
  }
  if (holes.length > 60) throw new Error('Board too large for the solver');

  const at = (r: number, c: number) =>
    r < 0 || c < 0 || r >= rows || c >= cols ? -1 : indexAt[r * cols + c];

  const moves: Move[] = [];
  const movesFrom: number[][] = holes.map(() => []);
  holes.forEach(({ r, c }, from) => {
    for (const [dr, dc] of DIRS) {
      const over = at(r + dr, c + dc);
      const to = at(r + 2 * dr, c + 2 * dc);
      if (over >= 0 && to >= 0) {
        movesFrom[from].push(moves.length);
        moves.push({ from, over, to });
      }
    }
  });

  const maskLo = new Int32Array(moves.length);
  const maskHi = new Int32Array(moves.length);
  const needLo = new Int32Array(moves.length);
  const needHi = new Int32Array(moves.length);
  moves.forEach((m, i) => {
    const [fl, fh] = bit(m.from);
    const [ol, oh] = bit(m.over);
    const [tl, th] = bit(m.to);
    maskLo[i] = fl | ol | tl;
    maskHi[i] = fh | oh | th;
    needLo[i] = fl | ol;
    needHi[i] = fh | oh;
  });

  const center = at(Math.floor(rows / 2), Math.floor(cols / 2));
  return { id, name, rows, cols, holes, indexAt, moves, movesFrom, center, maskLo, maskHi, needLo, needHi };
}

export function holeAt(board: Board, r: number, c: number): number {
  if (r < 0 || c < 0 || r >= board.rows || c >= board.cols) return -1;
  return board.indexAt[r * board.cols + c];
}

export function fullState(board: Board, empty: number[]): State {
  const state = new Uint8Array(board.holes.length).fill(1);
  for (const hole of empty) state[hole] = 0;
  return state;
}

/** Build a state from a picture: 'o' is a marble, anything else is empty. */
export function stateFromPattern(board: Board, pattern: string[]): State {
  const state = new Uint8Array(board.holes.length);
  board.holes.forEach(({ r, c }, i) => {
    if (pattern[r]?.[c] === 'o') state[i] = 1;
  });
  return state;
}

export function countPegs(state: State): number {
  let n = 0;
  for (let i = 0; i < state.length; i++) n += state[i];
  return n;
}

export function isLegal(state: State, move: Move): boolean {
  return state[move.from] === 1 && state[move.over] === 1 && state[move.to] === 0;
}

export function movesForPeg(board: Board, state: State, from: number): Move[] {
  const out: Move[] = [];
  for (const i of board.movesFrom[from]) {
    if (isLegal(state, board.moves[i])) out.push(board.moves[i]);
  }
  return out;
}

export function legalMoves(board: Board, state: State): Move[] {
  return board.moves.filter((m) => isLegal(state, m));
}

export function hasAnyMove(board: Board, state: State): boolean {
  return board.moves.some((m) => isLegal(state, m));
}

export function applyMove(state: State, move: Move): State {
  const next = state.slice();
  next[move.from] = 0;
  next[move.over] = 0;
  next[move.to] = 1;
  return next;
}

export function undoMove(state: State, move: Move): State {
  const prev = state.slice();
  prev[move.from] = 1;
  prev[move.over] = 1;
  prev[move.to] = 0;
  return prev;
}

/** Stars for a finished board: 3 = one marble on the target, 2 = one marble, 1 = two left. */
export function starsFor(state: State, target: number): number {
  const pegs = countPegs(state);
  if (pegs === 1) return state[target] === 1 ? 3 : 2;
  return pegs === 2 ? 1 : 0;
}
