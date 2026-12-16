import { store } from '../store';

export interface Skin {
  id: string;
  name: string;
  /** Total stars needed to unlock. */
  need: number;
  light: string;
  mid: string;
  dark: string;
  swirl: string;
  glow: string;
}

/** Emerald comes first on purpose: the original 2010s Marble Mystic had green marbles. */
export const SKINS: Skin[] = [
  { id: 'emerald', name: 'Emerald', need: 0, light: '#c9ffdc', mid: '#1fc46f', dark: '#05422a', swirl: '#e4ff8f', glow: '#4dffa0' },
  { id: 'sapphire', name: 'Sapphire', need: 12, light: '#cfe6ff', mid: '#2f7df2', dark: '#0a2266', swirl: '#7ef3ff', glow: '#5aa8ff' },
  { id: 'amber', name: 'Amber', need: 30, light: '#ffeec2', mid: '#f59a1b', dark: '#662704', swirl: '#fff06a', glow: '#ffb347' },
  { id: 'amethyst', name: 'Amethyst', need: 50, light: '#f0d4ff', mid: '#9a4df0', dark: '#2f0f5c', swirl: '#ff8be6', glow: '#c07bff' },
  { id: 'rose', name: 'Rose Quartz', need: 72, light: '#ffdde9', mid: '#f0548c', dark: '#670e32', swirl: '#ffd08a', glow: '#ff7aa8' },
  { id: 'moonstone', name: 'Moonstone', need: 95, light: '#ffffff', mid: '#b4c4e8', dark: '#414f76', swirl: '#9ff0ff', glow: '#d6e4ff' },
  { id: 'aurum', name: 'Aurum', need: 120, light: '#fff3c4', mid: '#3a2c0c', dark: '#0d0a04', swirl: '#ffd24d', glow: '#ffd24d' },
];

export function currentSkin(): Skin {
  const skin = SKINS.find((s) => s.id === store.settings.skin) ?? SKINS[0];
  return skin.need <= store.totalStars() ? skin : SKINS[0];
}

export function skinVars(skin: Skin): string {
  return `--m-light:${skin.light};--m-mid:${skin.mid};--m-dark:${skin.dark};--m-swirl:${skin.swirl};--m-glow:${skin.glow};`;
}

export function applySkin() {
  const skin = currentSkin();
  const root = document.documentElement.style;
  root.setProperty('--m-light', skin.light);
  root.setProperty('--m-mid', skin.mid);
  root.setProperty('--m-dark', skin.dark);
  root.setProperty('--m-swirl', skin.swirl);
  root.setProperty('--m-glow', skin.glow);
}

export function skinColors(): string[] {
  const s = currentSkin();
  return [s.light, s.mid, s.swirl, s.glow, '#ffffff'];
}

/** Skins that became available when the star total went from `before` to `after`. */
export function newlyUnlockedSkins(before: number, after: number): Skin[] {
  return SKINS.filter((s) => s.need > before && s.need <= after);
}
