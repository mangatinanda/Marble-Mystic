import { sfx } from '../fx/audio';

export interface View {
  el: HTMLElement;
  /** Called once the element is in the document; animations must start here, not before. */
  mounted?: () => void;
  destroy?: () => void;
}

/** Parses markup into a single element. Only ever fed strings written in this codebase. */
export function el<T extends HTMLElement = HTMLElement>(markup: string): T {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild as T;
}

export function go(path: string) {
  if (location.hash === `#${path}`) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = path;
}

export function fmtTime(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const svg = (body: string, fill = false) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="${fill ? 'currentColor' : 'none'}" stroke="${
    fill ? 'none' : 'currentColor'
  }" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const icons = {
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  undo: svg('<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5 5 0 0 1 0 10h-4"/>'),
  restart: svg('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>'),
  hint: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3z"/>'),
  soundOn: svg('<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  soundOff: svg('<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>'),
  settings: svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  star: svg('<path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z"/>', true),
  flame: svg('<path d="M12 2.5c.6 3.4 4.7 5.2 4.7 10.2a4.7 4.7 0 0 1-9.4 0c0-1.5.6-2.8 1.5-3.7.2 1.3.9 2.1 1.7 2.3-.4-3 .1-6.3 1.5-8.8z"/>', true),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  share: svg('<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'),
  play: svg('<path d="M7 4.5v15l12-7.5z"/>', true),
  next: svg('<path d="M9 5l7 7-7 7"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
};

export function starRow(stars: number, cls = ''): string {
  let out = `<span class="stars ${cls}" role="img" aria-label="${stars} of 3 stars">`;
  for (let i = 0; i < 3; i++) out += `<i class="star${i < stars ? ' on' : ''}">${icons.star}</i>`;
  return out + '</span>';
}

/* ---------- Toasts ---------- */

let toastTimer = 0;

export function toast(message: string, action?: { label: string; run: () => void }, ms = 3200) {
  const root = document.getElementById('toast-root')!;
  root.replaceChildren();
  window.clearTimeout(toastTimer);
  const node = el(`<div class="toast"><span>${message}</span></div>`);
  if (action) {
    const btn = el<HTMLButtonElement>(`<button class="toast-action">${action.label}</button>`);
    btn.addEventListener('click', () => {
      node.remove();
      action.run();
    });
    node.append(btn);
  }
  root.append(node);
  toastTimer = window.setTimeout(() => node.remove(), action ? Math.max(ms, 7000) : ms);
}

export function clearToast() {
  window.clearTimeout(toastTimer);
  document.getElementById('toast-root')?.replaceChildren();
}

/* ---------- Sheets (native <dialog>, so focus trapping and Escape come free) ---------- */

export function openSheet(title: string, body: HTMLElement): HTMLDialogElement {
  const dialog = el<HTMLDialogElement>(
    `<dialog class="sheet"><div class="sheet-head"><h2>${title}</h2><button class="icon-btn" data-close aria-label="Close">${icons.close}</button></div></dialog>`,
  );
  dialog.append(body);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || (e.target as HTMLElement).closest('[data-close]')) dialog.close();
  });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  sfx.tap();
  return dialog;
}
