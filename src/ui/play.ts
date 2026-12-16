import { buzz, sfx } from '../fx/audio';
import { burst, calm, confetti } from '../fx/particles';
import {
  applyMove,
  countPegs,
  hasAnyMove,
  holeAt,
  isLegal,
  movesForPeg,
  starsFor,
  undoMove,
  type Move,
  type State,
} from '../game/board';
import { WORLDS, nextLevelId, type Puzzle } from '../game/levels';
import { requestHint } from '../hint-client';
import { store } from '../store';
import { clearToast, el, fmtTime, go, icons, starRow, toast, type View } from './kit';
import { applySkin, newlyUnlockedSkins, skinColors } from './skins';

/** How far the plate extends past the outer holes, in cells. */
const PLATE_PAD = 0.36;

function plateSvg(puzzle: Puzzle): string {
  const { rows, cols, holes } = puzzle.board;
  const rects = holes.map(({ r, c }) => `<rect x="${c}" y="${r}" width="1" height="1"/>`).join('');
  const w = cols + PLATE_PAD * 2;
  const hgt = rows + PLATE_PAD * 2;
  return `<svg class="plate" viewBox="${-PLATE_PAD} ${-PLATE_PAD} ${w} ${hgt}" aria-hidden="true"
    style="left:${(-PLATE_PAD / cols) * 100}%;top:${(-PLATE_PAD / rows) * 100}%;width:${(w / cols) * 100}%;height:${(hgt / rows) * 100}%">
    <defs><linearGradient id="plate-fill" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${cols * 0.6}" y2="${rows}">
      <stop offset="0" class="plate-a"/><stop offset="1" class="plate-b"/></linearGradient></defs>
    <g class="plate-lip" stroke-linejoin="round" stroke-width="0.6" transform="translate(0 0.13)">${rects}</g>
    <g class="plate-rim" stroke-linejoin="round" stroke-width="0.6" transform="translate(0 -0.025)">${rects}</g>
    <g fill="url(#plate-fill)" stroke="url(#plate-fill)" stroke-linejoin="round" stroke-width="0.6">${rects}</g>
  </svg>`;
}

interface Step {
  /** Index into board.moves. */
  mi: number;
  /** True when this jump continues the previous one with the same marble. */
  chain: boolean;
}

export function playView(puzzle: Puzzle): View {
  const board = puzzle.board;
  const { rows, cols } = board;
  const hue = puzzle.kind === 'journey' ? WORLDS[puzzle.world!].hue : 14;
  const fitW = cols / (cols + PLATE_PAD * 2);
  const fitH = rows / (rows + PLATE_PAD * 2 + 0.2);

  const root = el(`<section class="screen play">
    <header class="topbar">
      <button class="icon-btn" data-act="back" aria-label="Back">${icons.back}</button>
      <div class="play-title"><small>${puzzle.title}</small><b>${puzzle.label}${puzzle.name ? ` · ${puzzle.name}` : ''}</b></div>
      <button class="icon-btn" data-act="sound" aria-label="Toggle sound"></button>
    </header>
    <div class="stats">
      <div class="stat"><b data-pegs>0</b><span>marbles</span></div>
      <div class="best" data-best></div>
      <div class="stat"><b data-moves>0</b><span>moves</span></div>
    </div>
    <p class="coach" data-coach></p>
    <div class="board-wrap">
      <div class="board" style="--cols:${cols};--rows:${rows};--fit-w:${fitW};--fit-h:${fitH}">
        ${plateSvg(puzzle)}
        <div class="holes"></div>
        <div class="marbles"></div>
        <div class="overlay"></div>
      </div>
    </div>
    <footer class="controls">
      <button class="ctl" data-act="undo">${icons.undo}<span>Undo</span></button>
      <button class="ctl" data-act="restart">${icons.restart}<span>Restart</span></button>
      <button class="ctl" data-act="hint">${icons.hint}<span>Hint</span></button>
    </footer>
    <div class="result" hidden></div>
  </section>`);

  const boardEl = root.querySelector<HTMLElement>('.board')!;
  const holesEl = root.querySelector<HTMLElement>('.holes')!;
  const marblesEl = root.querySelector<HTMLElement>('.marbles')!;
  const overlayEl = root.querySelector<HTMLElement>('.overlay')!;
  const resultEl = root.querySelector<HTMLElement>('.result')!;
  const pegsEl = root.querySelector<HTMLElement>('[data-pegs]')!;
  const movesEl = root.querySelector<HTMLElement>('[data-moves]')!;
  const bestEl = root.querySelector<HTMLElement>('[data-best]')!;
  const coachEl = root.querySelector<HTMLElement>('[data-coach]')!;
  const undoBtn = root.querySelector<HTMLButtonElement>('[data-act="undo"]')!;
  const hintBtn = root.querySelector<HTMLButtonElement>('[data-act="hint"]')!;
  const soundBtn = root.querySelector<HTMLButtonElement>('[data-act="sound"]')!;

  let state: State = puzzle.start.slice();
  const history: Step[] = [];
  const marbleEls = new Map<number, HTMLElement>();
  const holeEls: HTMLButtonElement[] = [];
  const running = new WeakMap<HTMLElement, Animation[]>();
  const timers = new Set<number>();
  let selected = -1;
  let combo = 0;
  let finished = false;
  let busy = false;
  let alive = true;
  /** Bumped on every change so a slow hint can tell it is out of date. */
  let version = 0;
  let hintPending = false;
  /** Lets Restart cancel a rewind that is still stepping back. */
  let rewindToken = 0;
  let warnedOffTarget = false;
  let elapsed = 0;
  let lastTick = 0;
  /** Whether the last board input came from the keyboard, so focus only moves for those players. */
  let usingKeys = false;

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (alive) fn();
    }, ms);
    timers.add(id);
  };

  const speed = () => (calm.matches ? 150 : 300);
  const pos = (i: number) => `${board.holes[i].c * 100}% ${board.holes[i].r * 100}%`;
  const place = (node: HTMLElement, i: number) => {
    node.style.setProperty('--r', String(board.holes[i].r));
    node.style.setProperty('--c', String(board.holes[i].c));
  };
  const moveCount = () => history.reduce((n, s) => n + (s.chain ? 0 : 1), 0);

  /** Idle gaps longer than a minute do not count against the clock. */
  const tick = () => {
    const now = performance.now();
    if (lastTick && !finished) elapsed += Math.min(now - lastTick, 60_000);
    lastTick = now;
  };

  /* ---------- Building the board ---------- */

  board.holes.forEach(({ r, c }, i) => {
    const hole = el<HTMLButtonElement>(
      `<button class="hole${i === puzzle.target ? ' goal' : ''}" data-i="${i}" style="--r:${r};--c:${c}"></button>`,
    );
    holeEls.push(hole);
    holesEl.append(hole);
  });

  function makeMarble(i: number): HTMLElement {
    const node = el(
      `<div class="marble" style="--spin:${Math.floor(Math.random() * 360)}deg"><span class="m-shadow"></span><span class="m-body"></span></div>`,
    );
    place(node, i);
    marblesEl.append(node);
    marbleEls.set(i, node);
    return node;
  }

  function animate(node: HTMLElement, frames: Keyframe[] | PropertyIndexedKeyframes, opts: KeyframeAnimationOptions) {
    const a = node.animate(frames, opts);
    const list = running.get(node) ?? [];
    list.push(a);
    running.set(node, list);
    return a;
  }

  function settle(marble: HTMLElement) {
    for (const part of [marble, ...Array.from(marble.children)] as HTMLElement[]) {
      running.get(part)?.forEach((a) => a.cancel());
      running.delete(part);
    }
  }

  function popIn(node: HTMLElement, delay = 0) {
    animate(
      node,
      [
        { transform: 'scale(0)', opacity: 0 },
        { transform: 'scale(1.14)', opacity: 1, offset: 0.7 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: calm.matches ? 120 : 340, delay, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' },
    );
  }

  function dealMarbles() {
    marblesEl.replaceChildren();
    marbleEls.clear();
    const mid = board.holes[board.center];
    state.forEach((peg, i) => {
      if (!peg) return;
      const { r, c } = board.holes[i];
      const ring = Math.hypot(r - mid.r, c - mid.c);
      popIn(makeMarble(i), calm.matches ? 0 : 60 + ring * 55);
    });
  }

  /* ---------- Drawing state ---------- */

  function refresh() {
    const pegs = countPegs(state);
    if (pegsEl.textContent !== String(pegs)) {
      pegsEl.textContent = String(pegs);
      pegsEl.classList.remove('bump');
      void pegsEl.offsetWidth;
      pegsEl.classList.add('bump');
    }
    movesEl.textContent = String(moveCount());
    undoBtn.disabled = history.length === 0;
    holeEls.forEach((hole, i) => {
      const { r, c } = board.holes[i];
      hole.setAttribute(
        'aria-label',
        `Row ${r + 1}, column ${c + 1}: ${state[i] ? 'marble' : 'empty'}${i === puzzle.target ? ', golden ring' : ''}`,
      );
    });
    const best = store.resultFor(puzzle.id);
    bestEl.innerHTML = best
      ? `${starRow(best.stars, 'tiny')}<span>best ${best.moves} moves</span>`
      : `${starRow(0, 'tiny')}<span>land on the ring</span>`;
    soundBtn.innerHTML = store.settings.sound ? icons.soundOn : icons.soundOff;
  }

  function clearMarks() {
    for (const m of marbleEls.values()) m.classList.remove('selected', 'hinted');
    for (const h of holeEls) h.classList.remove('can', 'hinted', 'hover');
  }

  function deselect() {
    selected = -1;
    clearMarks();
  }

  function select(i: number, quiet = false) {
    clearMarks();
    selected = i;
    marbleEls.get(i)?.classList.add('selected');
    for (const m of movesForPeg(board, state, i)) holeEls[m.to].classList.add('can');
    if (!quiet) sfx.select();
  }

  function deny(i: number) {
    const body = marbleEls.get(i)?.querySelector<HTMLElement>('.m-body');
    if (body) {
      animate(
        body,
        { transform: ['translateX(0)', 'translateX(-9%)', 'translateX(8%)', 'translateX(-5%)', 'translateX(0)'] },
        { duration: 260, easing: 'ease-out' },
      );
    }
    sfx.deny();
    buzz(30);
  }

  function ring(i: number, gold = false) {
    const node = el(`<i class="ring${gold ? ' gold' : ''}"></i>`);
    place(node, i);
    overlayEl.append(node);
    node.addEventListener('animationend', () => node.remove());
  }

  function comboPop(i: number, n: number) {
    const words = n >= 5 ? 'Unstoppable!' : n === 4 ? 'Sweep!' : n === 3 ? 'Nice!' : '';
    const node = el(`<span class="combo"><b>×${n}</b>${words ? `<em>${words}</em>` : ''}</span>`);
    place(node, i);
    overlayEl.append(node);
    node.addEventListener('animationend', () => node.remove());
  }

  /* ---------- Moves ---------- */

  function fly(marble: HTMLElement, from: number, to: number, fromPx?: string) {
    settle(marble);
    place(marble, to);
    marble.style.translate = '';
    marble.classList.remove('dragging');
    marble.classList.add('flying');
    const d = speed();
    animate(marble, { translate: [fromPx ?? pos(from), pos(to)] }, { duration: d, easing: 'cubic-bezier(.45,.05,.25,1)' })
      .finished.then(() => marble.classList.remove('flying'))
      .catch(() => {});
    const body = marble.querySelector<HTMLElement>('.m-body')!;
    const shadow = marble.querySelector<HTMLElement>('.m-shadow')!;
    animate(
      body,
      [
        { transform: 'translateY(0) scale(1)' },
        { transform: 'translateY(-28%) scale(1.28)', offset: 0.42 },
        { transform: 'translateY(0) scale(1)', offset: 0.76 },
        { transform: 'translateY(5%) scale(1.13, 0.87)', offset: 0.86 },
        { transform: 'translateY(0) scale(1)' },
      ],
      { duration: d * 1.4, easing: 'ease-out' },
    );
    animate(
      shadow,
      [
        { transform: 'translateY(0) scale(1)', opacity: 1 },
        { transform: 'translateY(26%) scale(1.3)', opacity: 0.35, offset: 0.42 },
        { transform: 'translateY(0) scale(1)', opacity: 1, offset: 0.76 },
        { transform: 'translateY(0) scale(1)', opacity: 1 },
      ],
      { duration: d * 1.4, easing: 'ease-out' },
    );
  }

  function shatter(marble: HTMLElement, hole: number, power: number) {
    marble.classList.add('doomed');
    later(() => {
      if (!marble.isConnected) return;
      const box = marble.getBoundingClientRect();
      burst(box.left + box.width / 2, box.top + box.height / 2, skinColors(), 14 + power * 5, 0.85 + power * 0.12);
      ring(hole);
      marble
        .animate(
          [
            { transform: 'scale(1)', opacity: 1, filter: 'brightness(1)' },
            { transform: 'scale(1.5)', opacity: 0, filter: 'brightness(2.4)' },
          ],
          { duration: 230, easing: 'ease-out', fill: 'forwards' },
        )
        .finished.then(() => marble.remove())
        .catch(() => marble.remove());
    }, speed() * 0.4);
  }

  function persist() {
    tick();
    store.setProgress(history.length && !finished ? { id: puzzle.id, moves: history.map((s) => s.mi), ms: elapsed } : null);
  }

  function play(move: Move, fromPx?: string) {
    if (finished || busy || !isLegal(state, move)) return;
    version++;
    clearToast();
    if (!lastTick) lastTick = performance.now();
    const prev = history[history.length - 1];
    const chain = !!prev && board.moves[prev.mi].to === move.from;
    history.push({ mi: board.moves.indexOf(move), chain });
    state = applyMove(state, move);
    combo = chain ? combo + 1 : 1;

    const mover = marbleEls.get(move.from)!;
    const victim = marbleEls.get(move.over)!;
    marbleEls.delete(move.from);
    marbleEls.delete(move.over);
    marbleEls.set(move.to, mover);
    fly(mover, move.from, move.to, fromPx);
    shatter(victim, move.over, Math.min(combo, 5));

    sfx.jump(combo > 1 ? combo + 1 : history.length % 3);
    sfx.land();
    buzz(combo > 1 ? 16 : 9);
    if (combo > 1) later(() => comboPop(move.to, combo), speed() * 0.5);
    coachEl.classList.add('gone');

    refresh();
    persist();
    if (!hasAnyMove(board, state)) {
      deselect();
      finish();
    } else if (movesForPeg(board, state, move.to).length) {
      select(move.to, true);
    } else {
      deselect();
    }
  }

  function trailingCombo(): number {
    let n = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      n++;
      if (!history[i].chain) break;
    }
    return n;
  }

  function undo(quiet = false): boolean {
    const last = history.pop();
    if (!last) {
      if (!quiet) sfx.deny();
      return false;
    }
    version++;
    tick();
    closeResult();
    finished = false;
    const move = board.moves[last.mi];
    state = undoMove(state, move);
    const mover = marbleEls.get(move.to)!;
    marbleEls.delete(move.to);
    marbleEls.set(move.from, mover);
    mover.classList.remove('champion');
    settle(mover);
    place(mover, move.from);
    animate(mover, { translate: [pos(move.to), pos(move.from)] }, { duration: speed() * 0.7, easing: 'cubic-bezier(.3,.7,.3,1)' });
    popIn(makeMarble(move.over), speed() * 0.25);
    combo = trailingCombo();
    deselect();
    refresh();
    persist();
    sfx.undo();
    return true;
  }

  function restart() {
    version++;
    rewindToken++;
    clearToast();
    closeResult();
    history.length = 0;
    state = puzzle.start.slice();
    finished = false;
    busy = false;
    combo = 0;
    elapsed = 0;
    lastTick = 0;
    warnedOffTarget = false;
    selected = -1;
    clearMarks();
    dealMarbles();
    refresh();
    store.setProgress(null);
    coachEl.classList.remove('gone');
  }

  /** Steps back one move at a time so the player can watch where it went wrong. */
  function rewindTo(count: number, done?: () => void) {
    busy = true;
    const token = ++rewindToken;
    const gap = calm.matches ? 50 : Math.max(55, Math.min(130, 1500 / Math.max(1, history.length - count)));
    const step = () => {
      if (token !== rewindToken) return;
      if (history.length > count && undo(true)) later(step, gap);
      else {
        busy = false;
        done?.();
      }
    };
    step();
  }

  /* ---------- Hints ---------- */

  function showHint(move: Move) {
    select(move.from, true);
    marbleEls.get(move.from)?.classList.add('hinted');
    holeEls[move.to].classList.add('hinted');
    sfx.hint();
  }

  async function hint(rescue = false) {
    if (hintPending || busy || (finished && !rescue)) return;
    hintPending = true;
    hintBtn.classList.add('thinking');
    const mine = version;
    const answer = await requestHint({
      boardId: board.id,
      start: Array.from(puzzle.start),
      moves: history.map((s) => s.mi),
      target: puzzle.target,
      solution: puzzle.solution,
    });
    hintPending = false;
    hintBtn.classList.remove('thinking');
    if (!alive || mine !== version) return;

    if (answer.kind === 'move') {
      showHint(board.moves[answer.move]);
      if (!answer.onTarget && !warnedOffTarget) {
        warnedOffTarget = true;
        toast('The golden ring is out of reach now, but you can still get down to one marble.');
      }
      return;
    }
    const back = history.length - answer.rewindTo;
    const plural = back === 1 ? 'move' : 'moves';
    const after = () => toast(`Rewound ${back} ${plural} to a spot you can still win from.`);
    if (rescue) {
      closeResult();
      finished = false;
      rewindTo(answer.rewindTo, after);
      return;
    }
    sfx.deny();
    toast(answer.certain ? 'Dead end: no way down to one marble from here.' : "I can't see a way through from here.", {
      label: `Rewind ${back} ${plural}`,
      run: () => rewindTo(answer.rewindTo, after),
    });
  }

  /* ---------- Finishing ---------- */

  function finish() {
    tick();
    finished = true;
    const stars = starsFor(state, puzzle.target);
    const pegs = countPegs(state);
    const result = { stars, moves: moveCount(), ms: elapsed };
    const before = store.totalStars();
    const previous = store.resultFor(puzzle.id);
    const improved = store.record(puzzle.id, result);
    const after = store.totalStars();
    store.setProgress(null);
    refresh();
    const skins = newlyUnlockedSkins(before, after);
    const worlds = WORLDS.filter((w) => w.unlock > before && w.unlock <= after);
    const mine = version;

    later(() => {
      if (mine !== version) return;
      if (stars >= 2) {
        for (const [i, m] of marbleEls) {
          m.classList.add('champion');
          ring(i, true);
        }
        confetti([...skinColors(), '#ffd36b'], stars === 3 ? 150 : 70);
        buzz([20, 50, 20, 50, 70]);
        sfx.win(stars);
      } else if (stars === 1) {
        sfx.win(1);
      } else {
        sfx.fail();
        buzz([40, 60, 40]);
      }
    }, speed() + 120);

    later(() => {
      if (mine !== version) return;
      showResult({ stars, pegs, result, previous, improved, skins: skins.map((s) => s.name), worlds: worlds.map((w) => w.name) });
      if (skins.length || worlds.length) later(() => sfx.unlock(), 1300);
    }, speed() + (stars >= 2 ? 900 : 520));
  }

  interface Outcome {
    stars: number;
    pegs: number;
    result: { stars: number; moves: number; ms: number };
    previous: { stars: number; moves: number; ms: number } | undefined;
    improved: boolean;
    skins: string[];
    worlds: string[];
  }

  function showResult(o: Outcome) {
    const { stars, pegs, result } = o;
    const headline = ['Stuck', 'So close!', 'Solved!', 'Flawless!'][stars];
    const sub = [
      `${pegs} marbles left and nowhere to jump. Step back and try another way.`,
      'Two marbles left. One better jump and it is solved.',
      'One marble left. Land it on the golden ring for the third star.',
      'One marble, right on the golden ring.',
    ][stars];
    const next = puzzle.kind === 'journey' ? nextLevelId(puzzle.id) : null;
    const nextOpen = (() => {
      if (!next || stars === 0) return false;
      const wi = WORLDS.findIndex((w) => next.startsWith(`${w.id}-`));
      return store.isWorldUnlocked(wi);
    })();
    const best = store.resultFor(puzzle.id);
    const record = o.improved && o.previous ? '<span class="pill gold">New best</span>' : '';

    const actions: string[] = [];
    if (stars === 0) {
      actions.push(`<button class="btn primary" data-do="undo">${icons.undo} Undo last move</button>`);
      actions.push(`<button class="btn ghost" data-do="rescue">Rewind to a winnable spot</button>`);
      actions.push(`<button class="btn ghost" data-do="retry">Start over</button>`);
    } else {
      if (puzzle.kind === 'daily') {
        actions.push(`<button class="btn primary" data-do="share">${icons.share} Share result</button>`);
      } else if (nextOpen) {
        actions.push(`<button class="btn primary" data-do="next">Next level ${icons.next}</button>`);
      } else {
        actions.push(`<button class="btn primary" data-do="journey">Back to Journey</button>`);
      }
      if (stars < 3) actions.push(`<button class="btn ghost" data-do="retry">Try for ${stars + 1} stars</button>`);
      if (stars < 2) actions.push(`<button class="btn ghost" data-do="rescue">Show me where it went wrong</button>`);
      if (puzzle.kind === 'daily') actions.push(`<button class="btn ghost" data-do="home">Home</button>`);
      else if (stars === 3 && nextOpen) actions.push(`<button class="btn ghost" data-do="retry">Play again</button>`);
    }

    const unlocks = [
      ...o.worlds.map((w) => `<div class="unlock"><span class="pill gold">New world</span> ${w} is open</div>`),
      ...o.skins.map((s) => `<div class="unlock"><span class="pill gold">New marble</span> ${s} unlocked</div>`),
    ].join('');
    const lockedNext =
      next && stars > 0 && !nextOpen
        ? `<p class="result-note">The next world needs more stars. Replay levels for three stars to open it.</p>`
        : '';

    resultEl.innerHTML = `<div class="result-card s${stars}" role="dialog" aria-label="${headline}">
      <div class="result-stars">${[0, 1, 2]
        .map((i) => `<i class="star${i < stars ? ' on' : ''}" style="--i:${i}">${icons.star}</i>`)
        .join('')}</div>
      <h2>${headline}</h2>
      <p class="result-sub">${sub}</p>
      <div class="result-stats">
        <div><b>${result.moves}</b><span>moves</span></div>
        <div><b>${fmtTime(result.ms)}</b><span>time</span></div>
        <div><b>${best ? best.moves : '–'}</b><span>best ${record}</span></div>
      </div>
      ${unlocks}${lockedNext}
      <div class="result-actions">${actions.join('')}</div>
    </div>`;
    resultEl.hidden = false;
    requestAnimationFrame(() => resultEl.classList.add('open'));
    for (let i = 0; i < stars; i++) later(() => sfx.star(i), 330 + i * 260);
    if (usingKeys) resultEl.querySelector<HTMLElement>('.btn')?.focus({ preventScroll: true });
  }

  function closeResult() {
    resultEl.classList.remove('open');
    resultEl.hidden = true;
    resultEl.replaceChildren();
  }

  async function share() {
    const best = store.resultFor(puzzle.id);
    if (!best) return;
    const text = `Marble Mystic Daily ${puzzle.label}\n${'★'.repeat(best.stars)}${'☆'.repeat(3 - best.stars)} · ${best.moves} moves · ${fmtTime(best.ms)}`;
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        toast('Result copied. Paste it anywhere.');
      }
    } catch {
      /* share sheet dismissed */
    }
  }

  resultEl.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
    if (!act) return;
    sfx.tap();
    if (act === 'undo') undo();
    else if (act === 'retry') restart();
    else if (act === 'rescue') {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-do]')!;
      btn.disabled = true;
      btn.textContent = 'Looking back through your moves…';
      void hint(true);
    }
    else if (act === 'share') void share();
    else if (act === 'home') go('/');
    else if (act === 'journey') go('/journey');
    else if (act === 'next') {
      const next = nextLevelId(puzzle.id);
      go(next ? `/play/${next}` : '/journey');
    }
  });

  /* ---------- Pointer input: tap-tap or drag ---------- */

  function holeFromPoint(x: number, y: number): number {
    const box = boardEl.getBoundingClientRect();
    const cell = box.width / cols;
    return holeAt(board, Math.floor((y - box.top) / cell), Math.floor((x - box.left) / cell));
  }

  /** The legal landing hole nearest the pointer, if the pointer is close enough to one. */
  function dropTarget(from: number, x: number, y: number): Move | null {
    const box = boardEl.getBoundingClientRect();
    const cell = box.width / cols;
    let best: Move | null = null;
    let bestDist = cell * 0.8;
    for (const m of movesForPeg(board, state, from)) {
      const { r, c } = board.holes[m.to];
      const d = Math.hypot(x - (box.left + (c + 0.5) * cell), y - (box.top + (r + 0.5) * cell));
      if (d < bestDist) {
        best = m;
        bestDist = d;
      }
    }
    return best;
  }

  let drag: { pointer: number; hole: number; node: HTMLElement; x: number; y: number; moved: boolean } | null = null;

  function tapHole(i: number) {
    if (finished || busy) return;
    if (state[i]) {
      if (!movesForPeg(board, state, i).length) {
        deselect();
        deny(i);
      } else if (selected !== i) select(i);
      return;
    }
    const move = selected >= 0 ? movesForPeg(board, state, selected).find((m) => m.to === i) : undefined;
    if (move) play(move);
    else deselect();
  }

  boardEl.addEventListener('pointerdown', (e) => {
    usingKeys = false;
    if (finished || busy || drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const i = holeFromPoint(e.clientX, e.clientY);
    if (i < 0) {
      deselect();
      return;
    }
    e.preventDefault();
    if (!state[i] || !movesForPeg(board, state, i).length) {
      tapHole(i);
      return;
    }
    // Tapping the marble that is already up keeps it up; tap elsewhere to put it down.
    if (selected !== i) select(i);
    drag = { pointer: e.pointerId, hole: i, node: marbleEls.get(i)!, x: e.clientX, y: e.clientY, moved: false };
    boardEl.setPointerCapture(e.pointerId);
  });

  boardEl.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const box = boardEl.getBoundingClientRect();
    const cell = box.width / cols;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > cell * 0.22) {
      drag.moved = true;
      settle(drag.node);
      drag.node.classList.add('dragging');
    }
    if (!drag.moved) return;
    drag.node.style.translate = `${e.clientX - box.left - cell / 2}px ${e.clientY - box.top - cell / 2}px`;
    const over = dropTarget(drag.hole, e.clientX, e.clientY);
    for (const h of holeEls) h.classList.toggle('hover', !!over && holeEls[over.to] === h);
  });

  const endDrag = (e: PointerEvent, cancelled: boolean) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const d = drag;
    drag = null;
    if (boardEl.hasPointerCapture(e.pointerId)) boardEl.releasePointerCapture(e.pointerId);
    if (!d.moved) return;
    const from = d.node.style.translate;
    const move = cancelled ? null : dropTarget(d.hole, e.clientX, e.clientY);
    if (move) {
      play(move, from);
      return;
    }
    d.node.classList.remove('dragging');
    d.node.style.translate = '';
    animate(d.node, { translate: [from, pos(d.hole)] }, { duration: 220, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    for (const h of holeEls) h.classList.remove('hover');
  };
  boardEl.addEventListener('pointerup', (e) => endDrag(e, false));
  boardEl.addEventListener('pointercancel', (e) => endDrag(e, true));

  /* ---------- Keyboard ---------- */

  holesEl.addEventListener('keydown', (e) => {
    const i = Number((e.target as HTMLElement).dataset.i);
    if (Number.isNaN(i)) return;
    const step: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    usingKeys = true;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      tapHole(i);
    } else if (step[e.key]) {
      e.preventDefault();
      const [dr, dc] = step[e.key];
      let { r, c } = board.holes[i];
      for (let n = 0; n < Math.max(rows, cols); n++) {
        r += dr;
        c += dc;
        const j = holeAt(board, r, c);
        if (j >= 0) {
          holeEls[j].focus();
          break;
        }
      }
    }
  });

  const onKey = (e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase();
    if (k === 'z' || k === 'u') undo();
    else if (k === 'h') void hint();
    else if (k === 'escape') deselect();
  };
  window.addEventListener('keydown', onKey);

  const onHide = () => {
    if (document.hidden) persist();
    else lastTick = lastTick ? performance.now() : 0;
  };
  document.addEventListener('visibilitychange', onHide);

  root.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('.topbar [data-act], .controls [data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'back') {
      sfx.tap();
      go(puzzle.kind === 'journey' ? '/journey' : '/');
    } else if (act === 'undo') undo();
    else if (act === 'restart') {
      sfx.tap();
      restart();
    } else if (act === 'hint') void hint();
    else if (act === 'sound') {
      store.setSetting('sound', !store.settings.sound);
      sfx.jump(2);
      refresh();
    }
  });

  /* ---------- Start: resume a saved game if there is one ---------- */

  const saved = store.progress;
  if (saved && saved.id === puzzle.id) {
    for (const mi of saved.moves) {
      const move = board.moves[mi];
      if (!move || !isLegal(state, move)) break;
      const prev = history[history.length - 1];
      history.push({ mi, chain: !!prev && board.moves[prev.mi].to === move.from });
      state = applyMove(state, move);
    }
    if (hasAnyMove(board, state)) {
      elapsed = saved.ms;
      combo = trailingCombo();
    } else {
      history.length = 0;
      state = puzzle.start.slice();
    }
  }

  applySkin();
  document.documentElement.style.setProperty('--hue', String(hue));
  coachEl.textContent = puzzle.tip ?? '';
  if (!puzzle.tip || history.length) coachEl.classList.add('gone');
  refresh();

  return {
    el: root,
    mounted() {
      dealMarbles();
      // First visit: point at the opening move so nobody has to read instructions.
      if (puzzle.id === 'grove-1' && !store.levelResult('grove-1') && history.length === 0) {
        later(() => {
          if (history.length === 0 && selected < 0) showHint(board.moves[puzzle.solution[0]]);
        }, 1100);
      }
    },
    destroy() {
      alive = false;
      if (!finished) persist();
      for (const id of timers) window.clearTimeout(id);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      clearToast();
    },
  };
}
