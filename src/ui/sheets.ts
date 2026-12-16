import { buzz, sfx } from '../fx/audio';
import { store } from '../store';
import { el, go, icons, openSheet, toast } from './kit';
import { SKINS, applySkin, currentSkin, skinVars } from './skins';

export function marbleDemo(): string {
  return `<div class="demo" aria-hidden="true">
    <i class="socket"></i><i class="socket"></i><i class="socket"></i>
    <span class="demo-marble jumper"><b class="m-body"></b></span>
    <span class="demo-marble victim"><b class="m-body"></b></span>
  </div>`;
}

export function openHowTo() {
  const body = el(`<div class="sheet-body howto">
    ${marbleDemo()}
    <ol>
      <li><b>Jump</b> a marble over its neighbour into an empty hole, straight across or straight down.</li>
      <li>The marble you jumped <b>vanishes</b>.</li>
      <li>Keep going until <b>one marble</b> is left. Land it on the golden ring for three stars.</li>
    </ol>
    <p class="muted">Chain jumps with the same marble for a combo; a whole chain counts as one move. Stuck? Undo is unlimited, and Hint will show a way through or rewind you out of a dead end.</p>
    <button class="btn primary" data-close>Got it</button>
  </div>`);
  openSheet('How to play', body);
}

export function openSkins(onChange?: () => void) {
  const total = store.totalStars();
  const active = currentSkin().id;
  const body = el(`<div class="sheet-body">
    <p class="muted">Earn stars in the Journey to unlock new marbles. You have <b>${total}</b>.</p>
    <div class="skin-grid">${SKINS.map((s) => {
      const locked = s.need > total;
      return `<button class="skin${s.id === active ? ' active' : ''}${locked ? ' locked' : ''}" data-skin="${s.id}" ${
        locked ? 'aria-disabled="true"' : ''
      } style="${skinVars(s)}">
        <span class="skin-marble"><b class="m-body"></b></span>
        <span class="skin-name">${s.name}</span>
        <span class="skin-need">${locked ? `${icons.lock} ${s.need} ${icons.star}` : s.id === active ? 'Selected' : 'Tap to use'}</span>
      </button>`;
    }).join('')}</div>
  </div>`);
  const dialog = openSheet('Marbles', body);
  body.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-skin]');
    if (!btn) return;
    const skin = SKINS.find((s) => s.id === btn.dataset.skin)!;
    if (skin.need > total) {
      sfx.deny();
      toast(`${skin.name} unlocks at ${skin.need} stars. ${skin.need - total} to go.`);
      return;
    }
    store.setSetting('skin', skin.id);
    applySkin();
    sfx.jump(3);
    buzz(10);
    dialog.close();
    onChange?.();
  });
}

export function openSettings(onChange?: () => void) {
  const row = (key: 'sound' | 'haptics', label: string, note: string) =>
    `<label class="setting"><span><b>${label}</b><small>${note}</small></span>
      <input type="checkbox" class="switch" data-key="${key}" ${store.settings[key] ? 'checked' : ''}></label>`;
  const body = el(`<div class="sheet-body">
    ${row('sound', 'Sound', 'Glass clinks and chimes')}
    ${row('haptics', 'Vibration', 'A light tap on each jump, where the device supports it')}
    <button class="btn ghost" data-act="how">How to play</button>
    <button class="btn ghost danger" data-act="reset">Reset all progress</button>
    <p class="muted center">Marble Mystic 2.0</p>
  </div>`);
  const dialog = openSheet('Settings', body);
  body.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    const key = input.dataset.key as 'sound' | 'haptics' | undefined;
    if (!key) return;
    store.setSetting(key, input.checked);
    if (input.checked) {
      sfx.jump(2);
      buzz(12);
    }
    onChange?.();
  });
  let armed = false;
  body.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'how') {
      dialog.close();
      openHowTo();
    } else if (act === 'reset') {
      const btn = body.querySelector<HTMLElement>('[data-act="reset"]')!;
      if (!armed) {
        armed = true;
        btn.textContent = 'Tap again to erase stars, streaks and unlocks';
        return;
      }
      store.reset();
      applySkin();
      dialog.close();
      toast('Progress reset.');
      go('/');
      onChange?.();
    }
  });
}
