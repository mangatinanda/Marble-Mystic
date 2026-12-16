import { sfx } from '../fx/audio';
import { MAX_STARS, dailyNumber, dailyPegs, dateKey, getLevel } from '../game/levels';
import { store } from '../store';
import { el, go, icons, starRow, type View } from './kit';
import { marbleDemo, openHowTo, openSettings, openSkins } from './sheets';
import { SKINS } from './skins';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function homeView(): View {
  const today = dateKey();
  const root = el('<section class="screen home"></section>');

  const draw = () => {
    const next = getLevel(store.nextUp())!;
    const total = store.totalStars();
    const daily = store.dailyResult(today);
    const streak = store.streak(today);
    const owned = SKINS.filter((s) => s.need <= total).length;
    const fresh = total === 0 && !store.progress;
    root.innerHTML = `
      <header class="topbar">
        <span></span>
        <div class="topbar-right">
          <button class="icon-btn" data-act="sound" aria-label="${store.settings.sound ? 'Mute' : 'Unmute'}">${
            store.settings.sound ? icons.soundOn : icons.soundOff
          }</button>
          <button class="icon-btn" data-act="settings" aria-label="Settings">${icons.settings}</button>
        </div>
      </header>
      <div class="hero">
        ${marbleDemo()}
        <h1 class="logo"><span>Marble</span> <span>Mystic</span></h1>
        <p class="tagline">Jump. Vanish. Leave one.</p>
      </div>
      <nav class="home-actions">
        <button class="btn primary big" data-act="play">
          <span class="btn-icon">${icons.play}</span>
          <span class="btn-text"><b>${fresh ? 'Play' : 'Continue'}</b><small>${next.title} · ${next.label}${
            next.name ? ` · ${next.name}` : ''
          }</small></span>
        </button>
        <button class="card daily${daily ? ' done' : ''}" data-act="daily">
          <span class="daily-badge">${icons.flame}<b>${streak}</b></span>
          <span class="card-text"><b>Daily Puzzle #${dailyNumber(today)}</b>
            <small>${WEEKDAYS[new Date().getDay()]} · ${dailyPegs(today)} marbles${
              streak > 1 ? ` · ${streak}-day streak` : ''
            }</small></span>
          <span class="card-end">${daily ? starRow(daily.stars) : `<span class="pill">New</span>`}</span>
        </button>
        <div class="tiles">
          <button class="card tile" data-act="journey"><b>Journey</b><small>${icons.star} ${total} / ${MAX_STARS}</small></button>
          <button class="card tile" data-act="skins"><span class="tile-marble"><b class="m-body"></b></span><b>Marbles</b><small>${owned} of ${SKINS.length}</small></button>
          <button class="card tile" data-act="how"><b>How to play</b><small>30 seconds</small></button>
        </div>
      </nav>`;
  };
  draw();

  root.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    sfx.tap();
    if (act === 'play') go(`/play/${store.nextUp()}`);
    else if (act === 'daily') go('/daily');
    else if (act === 'journey') go('/journey');
    else if (act === 'skins') openSkins(draw);
    else if (act === 'how') openHowTo();
    else if (act === 'settings') openSettings(draw);
    else if (act === 'sound') {
      store.setSetting('sound', !store.settings.sound);
      sfx.jump(2);
      draw();
    }
  });

  return { el: root };
}
