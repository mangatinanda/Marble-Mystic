import './styles/main.css';
import { unlockAudio } from './fx/audio';
import { calm } from './fx/particles';
import { dailyPuzzle, dateKey, getLevel, WORLDS } from './game/levels';
import { store } from './store';
import { homeView } from './ui/home';
import { journeyView } from './ui/journey';
import { go, type View } from './ui/kit';
import { playView } from './ui/play';
import { applySkin } from './ui/skins';

const app = document.getElementById('app')!;
let current: View | null = null;

const HOME_HUE = 168;

function build(): View {
  const path = location.hash.replace(/^#/, '') || '/';
  const root = document.documentElement.style;
  if (path === '/journey') {
    root.setProperty('--hue', String(HOME_HUE));
    return journeyView();
  }
  if (path === '/daily') return playView(dailyPuzzle(dateKey()));
  const match = path.match(/^\/play\/([a-z]+-\d+)$/);
  if (match) {
    const level = getLevel(match[1]);
    if (level && store.isLevelUnlocked(level.world!, level.index!)) return playView(level);
    if (level) root.setProperty('--hue', String(WORLDS[level.world!].hue));
    return journeyView();
  }
  root.setProperty('--hue', String(HOME_HUE));
  return homeView();
}

function swap() {
  current?.destroy?.();
  document.querySelectorAll('dialog[open]').forEach((d) => (d as HTMLDialogElement).close());
  current = build();
  app.replaceChildren(current.el);
  current.mounted?.();
}

function render() {
  if (document.startViewTransition && !calm.matches && current) document.startViewTransition(swap);
  else swap();
}

applySkin();
unlockAudio();
window.addEventListener('hashchange', render);
render();

// Opening a play link that is not unlocked lands on the Journey; keep the URL honest.
if (location.hash.startsWith('#/play/') && !app.querySelector('.play')) go('/journey');

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
