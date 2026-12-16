import { getBoard, fullState, stateFromPattern, type Board, type State } from './board';
import { generate } from './generator';
import { solve } from './solver';
import { makeRng, randInt } from './rng';

export interface Puzzle {
  id: string;
  kind: 'journey' | 'daily';
  /** World name, or "Daily Puzzle". */
  title: string;
  /** Short tag such as "2-5" or "#12". */
  label: string;
  /** Proper name for the classics ("Pyramid"), otherwise null. */
  name: string | null;
  board: Board;
  start: State;
  target: number;
  /** A known solution as indices into board.moves. */
  solution: number[];
  tip?: string;
  world?: number;
  index?: number;
}

interface LevelSpec {
  pegs?: number;
  name?: string;
  pattern?: string[];
  /** A full board with these holes left empty. */
  empty?: 'center';
  tip?: string;
}

export interface WorldDef {
  id: string;
  name: string;
  blurb: string;
  boardId: string;
  /** Total stars needed to enter. */
  unlock: number;
  hue: number;
  levels: LevelSpec[];
}

export const WORLDS: WorldDef[] = [
  {
    id: 'grove',
    name: 'Moss Grove',
    blurb: 'Where every marble learns to jump',
    boardId: 'plus',
    unlock: 0,
    hue: 152,
    levels: [
      { pegs: 3, tip: 'Tap a marble, then tap the glowing hole to jump.' },
      { pegs: 4, tip: 'Jumped marbles vanish. Leave just one!' },
      { pegs: 5, tip: 'End on the golden ring for all three stars.' },
      { pegs: 6, tip: 'Keep jumping with the same marble to build a combo.' },
      { pegs: 7 },
      { pegs: 9 },
      { pegs: 11 },
      { pegs: 13 },
    ],
  },
  {
    id: 'court',
    name: 'Old Court',
    blurb: 'The classic board and its famous riddles',
    boardId: 'english',
    unlock: 8,
    hue: 268,
    levels: [
      { name: 'Cross', pattern: ['.......', '...o...', '..ooo..', '...o...', '...o...', '.......', '.......'] },
      { name: 'Plus', pattern: ['.......', '...o...', '...o...', '.ooooo.', '...o...', '...o...', '.......'] },
      { name: 'Fireplace', pattern: ['..ooo..', '..ooo..', '..ooo..', '..o.o..', '.......', '.......', '.......'] },
      { name: 'Embers', pegs: 13 },
      { name: 'Pyramid', pattern: ['.......', '...o...', '..ooo..', '.ooooo.', 'ooooooo', '.......', '.......'] },
      { name: 'Arrow', pattern: ['...o...', '..ooo..', '.ooooo.', '...o...', '...o...', '..ooo..', '..ooo..'] },
      { name: 'Diamond', pattern: ['...o...', '..ooo..', '.ooooo.', 'ooo.ooo', '.ooooo.', '..ooo..', '...o...'] },
      { name: 'The Classic', empty: 'center' },
    ],
  },
  {
    id: 'hall',
    name: 'Lantern Hall',
    blurb: 'Four extra corners, four new ways to get stuck',
    boardId: 'european',
    unlock: 20,
    hue: 38,
    levels: [{ pegs: 8 }, { pegs: 11 }, { pegs: 14 }, { pegs: 17 }, { pegs: 20 }, { pegs: 23 }, { pegs: 26 }, { pegs: 28 }],
  },
  {
    id: 'well',
    name: 'Star Well',
    blurb: 'A diamond with sharp, lonely tips',
    boardId: 'diamond',
    unlock: 36,
    hue: 200,
    levels: [{ pegs: 9 }, { pegs: 12 }, { pegs: 15 }, { pegs: 18 }, { pegs: 21 }, { pegs: 24 }, { pegs: 26 }, { pegs: 28 }],
  },
  {
    id: 'spire',
    name: 'Glass Cathedral',
    blurb: 'The grandest board. Bring patience',
    boardId: 'wiegleb',
    unlock: 54,
    hue: 322,
    levels: [{ pegs: 10 }, { pegs: 14 }, { pegs: 17 }, { pegs: 20 }, { pegs: 23 }, { pegs: 26 }, { pegs: 28 }, { pegs: 30 }],
  },
];

export const LEVELS_PER_WORLD = 8;
export const TOTAL_LEVELS = WORLDS.reduce((n, w) => n + w.levels.length, 0);
export const MAX_STARS = TOTAL_LEVELS * 3;

export function levelId(world: number, index: number): string {
  return `${WORLDS[world].id}-${index + 1}`;
}

export function allLevelIds(): string[] {
  return WORLDS.flatMap((w, wi) => w.levels.map((_, li) => levelId(wi, li)));
}

const puzzleCache = new Map<string, Puzzle>();

function buildLevel(wi: number, li: number): Puzzle {
  const world = WORLDS[wi];
  const spec = world.levels[li];
  const board = getBoard(world.boardId);
  const id = levelId(wi, li);
  let start: State;
  let target = board.center;
  let solution: number[];
  if (spec.pattern || spec.empty) {
    start = spec.pattern ? stateFromPattern(board, spec.pattern) : fullState(board, [board.center]);
    const solved = solve(board, start, { target, maxNodes: 2_000_000 });
    if (solved.status !== 'solved') throw new Error(`Level ${id} has no solution`);
    solution = solved.moves;
  } else {
    const g = generate(board, spec.pegs ?? 6, id, target);
    start = g.start;
    target = g.target;
    solution = g.solution.map((m) => board.moves.indexOf(m));
  }
  return {
    id,
    kind: 'journey',
    title: world.name,
    label: `${wi + 1}-${li + 1}`,
    name: spec.name ?? null,
    board,
    start,
    target,
    solution,
    tip: spec.tip,
    world: wi,
    index: li,
  };
}

export function getLevel(id: string): Puzzle | null {
  const cached = puzzleCache.get(id);
  if (cached) return cached;
  for (let wi = 0; wi < WORLDS.length; wi++) {
    for (let li = 0; li < WORLDS[wi].levels.length; li++) {
      if (levelId(wi, li) === id) {
        const p = buildLevel(wi, li);
        puzzleCache.set(id, p);
        return p;
      }
    }
  }
  return null;
}

export function nextLevelId(id: string): string | null {
  const ids = allLevelIds();
  const i = ids.indexOf(id);
  return i >= 0 && i + 1 < ids.length ? ids[i + 1] : null;
}

/* ---------- Daily puzzle ---------- */

const DAILY_EPOCH = Date.UTC(2026, 11, 16);
const DAILY_BOARDS = ['english', 'european', 'diamond', 'wiegleb'];
/** Sunday first. The week ramps up from an easy Monday to a hard Sunday. */
const DAILY_PEGS = [24, 12, 14, 16, 18, 20, 22];

export function dateKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function parseKey(key: string): [number, number, number] {
  const [y, m, d] = key.split('-').map(Number);
  return [y, m, d];
}

export function shiftDate(key: string, days: number): string {
  const [y, m, d] = parseKey(key);
  return dateKey(new Date(y, m - 1, d + days));
}

export function dailyNumber(key: string): number {
  const [y, m, d] = parseKey(key);
  return Math.round((Date.UTC(y, m - 1, d) - DAILY_EPOCH) / 86_400_000) + 1;
}

export function dailyPegs(key: string): number {
  const [y, m, d] = parseKey(key);
  return DAILY_PEGS[new Date(y, m - 1, d).getDay()];
}

export function dailyPuzzle(key: string): Puzzle {
  const id = `daily-${key}`;
  const cached = puzzleCache.get(id);
  if (cached) return cached;
  const rng = makeRng(id);
  const board = getBoard(DAILY_BOARDS[randInt(rng, DAILY_BOARDS.length)]);
  const target = rng() < 0.5 ? board.center : randInt(rng, board.holes.length);
  const g = generate(board, dailyPegs(key), id, target);
  const puzzle: Puzzle = {
    id,
    kind: 'daily',
    title: 'Daily Puzzle',
    label: `#${dailyNumber(key)}`,
    name: null,
    board,
    start: g.start,
    target: g.target,
    solution: g.solution.map((m) => board.moves.indexOf(m)),
  };
  puzzleCache.set(id, puzzle);
  return puzzle;
}
