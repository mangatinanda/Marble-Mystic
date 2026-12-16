import { describe, expect, test } from 'vitest';
import {
  applyMove,
  countPegs,
  fullState,
  getBoard,
  hasAnyMove,
  isLegal,
  legalMoves,
  movesForPeg,
  starsFor,
  stateFromPattern,
  undoMove,
  BOARD_IDS,
} from './board';
import { solve } from './solver';
import { generate } from './generator';
import { WORLDS, allLevelIds, dailyNumber, dailyPuzzle, getLevel, nextLevelId, shiftDate } from './levels';

describe('board', () => {
  test('hole counts match the classic boards', () => {
    expect(getBoard('plus').holes.length).toBe(21);
    expect(getBoard('english').holes.length).toBe(33);
    expect(getBoard('european').holes.length).toBe(37);
    expect(getBoard('diamond').holes.length).toBe(41);
    expect(getBoard('wiegleb').holes.length).toBe(45);
  });

  test('the English board has 76 jumps and 4 opening moves', () => {
    const b = getBoard('english');
    expect(b.moves.length).toBe(76);
    const start = fullState(b, [b.center]);
    expect(countPegs(start)).toBe(32);
    expect(legalMoves(b, start).length).toBe(4);
  });

  test('a jump removes the marble in between and undo restores it', () => {
    const b = getBoard('english');
    const start = fullState(b, [b.center]);
    const move = legalMoves(b, start)[0];
    const next = applyMove(start, move);
    expect(countPegs(next)).toBe(31);
    expect(next[move.from]).toBe(0);
    expect(next[move.over]).toBe(0);
    expect(next[move.to]).toBe(1);
    expect(isLegal(next, move)).toBe(false);
    expect(Array.from(undoMove(next, move))).toEqual(Array.from(start));
  });

  test('movesForPeg only lists jumps for that marble', () => {
    const b = getBoard('english');
    const s = stateFromPattern(b, ['.......', '.......', '.......', '.oo....', '.......', '.......', '.......']);
    const left = b.indexAt[3 * 7 + 1];
    const right = b.indexAt[3 * 7 + 2];
    expect(movesForPeg(b, s, left).map((m) => m.to)).toEqual([b.indexAt[3 * 7 + 3]]);
    expect(movesForPeg(b, s, right).map((m) => m.to)).toEqual([b.indexAt[3 * 7 + 0]]);
  });

  test('stars: target, any hole, two left, stuck', () => {
    const b = getBoard('english');
    const one = (i: number) => {
      const s = new Uint8Array(b.holes.length);
      s[i] = 1;
      return s;
    };
    expect(starsFor(one(b.center), b.center)).toBe(3);
    expect(starsFor(one(0), b.center)).toBe(2);
    const two = one(0);
    two[5] = 1;
    expect(starsFor(two, b.center)).toBe(1);
    two[9] = 1;
    expect(starsFor(two, b.center)).toBe(0);
  });
});

describe('solver', () => {
  test('solves the classic central game', () => {
    const b = getBoard('english');
    const start = fullState(b, [b.center]);
    const r = solve(b, start, { target: b.center });
    expect(r.status).toBe('solved');
    expect(r.moves.length).toBe(31);
    let s = start;
    for (const i of r.moves) {
      expect(isLegal(s, b.moves[i])).toBe(true);
      s = applyMove(s, b.moves[i]);
    }
    expect(starsFor(s, b.center)).toBe(3);
  });

  test('proves a dead position unsolvable', () => {
    const b = getBoard('english');
    const s = new Uint8Array(b.holes.length);
    s[0] = 1;
    s[b.holes.length - 1] = 1;
    expect(solve(b, s).status).toBe('unsolvable');
  });

  test('respects the target hole', () => {
    const b = getBoard('english');
    const s = stateFromPattern(b, ['.......', '.......', '.......', '.oo....', '.......', '.......', '.......']);
    expect(solve(b, s).status).toBe('solved');
    expect(solve(b, s, { target: b.center }).status).toBe('solved');
    expect(solve(b, s, { target: 0 }).status).toBe('unsolvable');
  });

  test('gives up when out of budget', () => {
    const b = getBoard('wiegleb');
    const r = solve(b, fullState(b, [b.center]), { maxNodes: 5000 });
    expect(r.status).toBe('timeout');
  });
});

describe('generator', () => {
  test.each(BOARD_IDS)('%s puzzles are solvable and deterministic', (id) => {
    const b = getBoard(id);
    for (const pegs of [3, 8, 13]) {
      const g = generate(b, pegs, 'test');
      expect(countPegs(g.start)).toBe(pegs);
      let s = g.start;
      for (const m of g.solution) {
        expect(isLegal(s, m)).toBe(true);
        s = applyMove(s, m);
      }
      expect(starsFor(s, g.target)).toBe(3);
      expect(Array.from(generate(b, pegs, 'test').start)).toEqual(Array.from(g.start));
    }
  });

  test('different seeds give different puzzles', () => {
    const b = getBoard('english');
    const a = Array.from(generate(b, 14, 'a').start).join('');
    const c = Array.from(generate(b, 14, 'c').start).join('');
    expect(a).not.toBe(c);
  });
});

describe('levels', () => {
  test('every journey level is solvable to three stars with its known solution', () => {
    const ids = allLevelIds();
    expect(ids.length).toBe(40);
    expect(new Set(ids).size).toBe(40);
    for (const id of ids) {
      const p = getLevel(id)!;
      expect(p, id).toBeTruthy();
      const spec = WORLDS[p.world!].levels[p.index!];
      if (spec.pegs) expect(countPegs(p.start), id).toBe(spec.pegs);
      expect(hasAnyMove(p.board, p.start), id).toBe(true);
      let s = p.start;
      for (const i of p.solution) {
        expect(isLegal(s, p.board.moves[i]), id).toBe(true);
        s = applyMove(s, p.board.moves[i]);
      }
      expect(starsFor(s, p.target), id).toBe(3);
    }
  });

  test('levels chain in order and stop at the end', () => {
    expect(nextLevelId('grove-8')).toBe('court-1');
    expect(nextLevelId('spire-8')).toBeNull();
  });

  test('daily puzzles are deterministic, numbered, and solvable', () => {
    expect(dailyNumber('2026-12-16')).toBe(1);
    expect(dailyNumber('2027-01-01')).toBe(17);
    let key = '2026-12-16';
    const seen = new Set<string>();
    for (let d = 0; d < 28; d++) {
      const p = dailyPuzzle(key);
      let s = p.start;
      for (const i of p.solution) s = applyMove(s, p.board.moves[i]);
      expect(starsFor(s, p.target), key).toBe(3);
      seen.add(p.board.id + Array.from(p.start).join(''));
      key = shiftDate(key, 1);
    }
    expect(seen.size).toBe(28);
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
  });
});
