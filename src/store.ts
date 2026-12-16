import { LEVELS_PER_WORLD, WORLDS, allLevelIds, levelId, shiftDate } from './game/levels';

export interface Result {
  stars: number;
  moves: number;
  ms: number;
}

export interface Settings {
  sound: boolean;
  haptics: boolean;
  skin: string;
}

interface Progress {
  id: string;
  moves: number[];
  ms: number;
}

interface Save {
  v: 1;
  levels: Record<string, Result>;
  daily: Record<string, Result>;
  settings: Settings;
  progress: Progress | null;
}

const KEY = 'marble-mystic.v1';

function blank(): Save {
  return { v: 1, levels: {}, daily: {}, settings: { sound: true, haptics: true, skin: 'emerald' }, progress: null };
}

function read(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    const parsed = JSON.parse(raw) as Partial<Save>;
    const base = blank();
    return {
      v: 1,
      levels: parsed.levels ?? {},
      daily: parsed.daily ?? {},
      settings: { ...base.settings, ...parsed.settings },
      progress: parsed.progress ?? null,
    };
  } catch {
    return blank();
  }
}

let save: Save = read();

function write() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* private mode or full disk: play on without saving */
  }
}

/** True when `a` beats `b`: more stars, then fewer moves, then less time. */
export function isBetter(a: Result, b: Result | undefined): boolean {
  if (!b) return true;
  if (a.stars !== b.stars) return a.stars > b.stars;
  if (a.moves !== b.moves) return a.moves < b.moves;
  return a.ms < b.ms;
}

/** Consecutive days with a solved daily, ending today or (not yet broken) yesterday. */
export function computeStreak(daily: Record<string, Result>, today: string): number {
  const done = (k: string) => (daily[k]?.stars ?? 0) > 0;
  let day = done(today) ? today : shiftDate(today, -1);
  let n = 0;
  while (done(day)) {
    n++;
    day = shiftDate(day, -1);
  }
  return n;
}

export const store = {
  get settings(): Settings {
    return save.settings;
  },
  setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
    save.settings[key] = value;
    write();
  },

  levelResult(id: string): Result | undefined {
    return save.levels[id];
  },
  dailyResult(date: string): Result | undefined {
    return save.daily[date];
  },
  resultFor(puzzleId: string): Result | undefined {
    return puzzleId.startsWith('daily-') ? save.daily[puzzleId.slice(6)] : save.levels[puzzleId];
  },

  /** Stores a result if it beats the old one. Returns whether it did. */
  record(puzzleId: string, result: Result): boolean {
    const isDaily = puzzleId.startsWith('daily-');
    const table = isDaily ? save.daily : save.levels;
    const k = isDaily ? puzzleId.slice(6) : puzzleId;
    if (result.stars === 0 || !isBetter(result, table[k])) return false;
    table[k] = result;
    write();
    return true;
  },

  totalStars(): number {
    let n = 0;
    for (const r of Object.values(save.levels)) n += r.stars;
    return n;
  },
  worldStars(wi: number): number {
    let n = 0;
    for (let li = 0; li < LEVELS_PER_WORLD; li++) n += save.levels[levelId(wi, li)]?.stars ?? 0;
    return n;
  },
  isWorldUnlocked(wi: number): boolean {
    return this.totalStars() >= WORLDS[wi].unlock;
  },
  isLevelUnlocked(wi: number, li: number): boolean {
    if (!this.isWorldUnlocked(wi)) return false;
    return li === 0 || (save.levels[levelId(wi, li - 1)]?.stars ?? 0) > 0;
  },
  /** The level the big Play button should open. */
  nextUp(): string {
    const ids = allLevelIds();
    for (let wi = 0; wi < WORLDS.length; wi++) {
      for (let li = 0; li < LEVELS_PER_WORLD; li++) {
        const id = levelId(wi, li);
        if (!save.levels[id] && this.isLevelUnlocked(wi, li)) return id;
      }
    }
    return ids.find((id) => (save.levels[id]?.stars ?? 0) < 3) ?? ids[ids.length - 1];
  },
  streak(today: string): number {
    return computeStreak(save.daily, today);
  },

  get progress(): Progress | null {
    return save.progress;
  },
  setProgress(p: Progress | null) {
    save.progress = p;
    write();
  },

  reset() {
    const settings = save.settings;
    save = blank();
    save.settings = { ...settings, skin: 'emerald' };
    write();
  },
};
