import { describe, expect, test } from 'vitest';
import { computeStreak, isBetter } from './store';
import { computeHint } from './game/hint';
import { getLevel } from './game/levels';
import { applyMove, countPegs, legalMoves } from './game/board';

const r = (stars: number, moves = 10, ms = 1000) => ({ stars, moves, ms });

describe('results', () => {
  test('more stars wins, then fewer moves, then less time', () => {
    expect(isBetter(r(1), undefined)).toBe(true);
    expect(isBetter(r(3, 20), r(2, 5))).toBe(true);
    expect(isBetter(r(2, 5), r(3, 20))).toBe(false);
    expect(isBetter(r(3, 9), r(3, 10))).toBe(true);
    expect(isBetter(r(3, 10, 900), r(3, 10, 1000))).toBe(true);
    expect(isBetter(r(3, 10, 1000), r(3, 10, 1000))).toBe(false);
  });

  test('streak counts back from today, or from yesterday if today is unplayed', () => {
    const daily = { '2026-12-14': r(2), '2026-12-15': r(3), '2026-12-16': r(1) };
    expect(computeStreak(daily, '2026-12-16')).toBe(3);
    expect(computeStreak(daily, '2026-12-17')).toBe(3);
    expect(computeStreak(daily, '2026-12-18')).toBe(0);
    expect(computeStreak({}, '2026-12-16')).toBe(0);
    expect(computeStreak({ '2026-12-16': r(0) }, '2026-12-16')).toBe(0);
  });
});

describe('hints', () => {
  const level = getLevel('court-5')!;
  const base = {
    boardId: level.board.id,
    start: Array.from(level.start),
    target: level.target,
    solution: level.solution,
  };

  test('following hints from the start earns three stars', () => {
    const moves: number[] = [];
    let s = level.start;
    while (countPegs(s) > 1) {
      const a = computeHint({ ...base, moves });
      expect(a.kind).toBe('move');
      if (a.kind !== 'move') return;
      moves.push(a.move);
      s = applyMove(s, level.board.moves[a.move]);
    }
    expect(s[level.target]).toBe(1);
  });

  test('a dead end reports how far to rewind, and the rewound spot is winnable', () => {
    // Play the first legal move every time until stuck; that reliably strands marbles.
    const moves: number[] = [];
    let s = level.start;
    for (;;) {
      const legal = legalMoves(level.board, s);
      if (!legal.length) break;
      moves.push(level.board.moves.indexOf(legal[0]));
      s = applyMove(s, legal[0]);
    }
    expect(countPegs(s)).toBeGreaterThan(1);
    const a = computeHint({ ...base, moves });
    expect(a.kind).toBe('dead');
    if (a.kind !== 'dead') return;
    expect(a.rewindTo).toBeLessThan(moves.length);
    const again = computeHint({ ...base, moves: moves.slice(0, a.rewindTo) });
    expect(again.kind).toBe('move');
  });
});
