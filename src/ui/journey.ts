import { sfx } from '../fx/audio';
import { getBoard } from '../game/board';
import { LEVELS_PER_WORLD, MAX_STARS, WORLDS, levelId } from '../game/levels';
import { store } from '../store';
import { el, go, icons, starRow, toast, type View } from './kit';

function miniBoard(boardId: string): string {
  const b = getBoard(boardId);
  let dots = '';
  for (let r = 0; r < b.rows; r++) {
    for (let c = 0; c < b.cols; c++) dots += `<i${b.indexAt[r * b.cols + c] >= 0 ? ' class="on"' : ''}></i>`;
  }
  return `<div class="mini-board" style="--cols:${b.cols}" aria-hidden="true">${dots}</div>`;
}

export function journeyView(): View {
  const total = store.totalStars();
  const nextUp = store.nextUp();
  const worlds = WORLDS.map((w, wi) => {
    const open = store.isWorldUnlocked(wi);
    const levels = w.levels
      .map((spec, li) => {
        const id = levelId(wi, li);
        const res = store.levelResult(id);
        const unlocked = store.isLevelUnlocked(wi, li);
        const cls = ['level', unlocked ? '' : 'locked', res ? 'done' : '', id === nextUp && unlocked ? 'next' : '']
          .filter(Boolean)
          .join(' ');
        const label = `Level ${wi + 1}-${li + 1}${spec.name ? `, ${spec.name}` : ''}${unlocked ? '' : ', locked'}`;
        return `<button class="${cls}" data-level="${id}" aria-label="${label}" ${unlocked ? '' : 'aria-disabled="true"'}>
          <b>${unlocked ? li + 1 : icons.lock}</b>
          ${spec.name && unlocked ? `<em>${spec.name}</em>` : ''}
          ${starRow(res?.stars ?? 0, 'tiny')}
        </button>`;
      })
      .join('');
    return `<article class="world${open ? '' : ' locked'}" style="--hue:${w.hue}">
      <div class="world-head">
        ${miniBoard(w.boardId)}
        <div class="world-text"><h3>${w.name}</h3><p>${w.blurb}</p></div>
        <div class="world-stars">${
          open ? `${icons.star}<b>${store.worldStars(wi)}</b>/${LEVELS_PER_WORLD * 3}` : `${icons.lock}`
        }</div>
      </div>
      ${
        open
          ? `<div class="levels">${levels}</div>`
          : `<p class="world-lock">Opens at <b>${w.unlock}</b> stars. You need ${w.unlock - total} more.</p>`
      }
    </article>`;
  }).join('');

  const root = el(`<section class="screen journey">
    <header class="topbar">
      <button class="icon-btn" data-act="back" aria-label="Back">${icons.back}</button>
      <h2>Journey</h2>
      <div class="star-total">${icons.star}<b>${total}</b>/${MAX_STARS}</div>
    </header>
    <div class="worlds">${worlds}</div>
  </section>`);

  root.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-act="back"]')) {
      sfx.tap();
      go('/');
      return;
    }
    const level = target.closest<HTMLElement>('[data-level]');
    if (!level) return;
    if (level.classList.contains('locked')) {
      sfx.deny();
      toast('Finish the level before it with at most two marbles left.');
      return;
    }
    sfx.tap();
    go(`/play/${level.dataset.level}`);
  });

  return {
    el: root,
    mounted: () => root.querySelector('.level.next')?.scrollIntoView({ block: 'center' }),
  };
}
