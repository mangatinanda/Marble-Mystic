# Marble Mystic

A glowing take on **Peg Solitaire** (BrainVita in India). Jump one marble over
another into an empty hole, the jumped marble vanishes, and you try to finish
with a single marble left on the board.

**Play it:** https://heartfelt-llama-fb86f3.netlify.app/

## What's in it

- **Journey**: 40 levels across five board shapes, from a 3-marble warm-up to the
  classic 32-marble board. Every level is checked to be solvable.
- **Daily Puzzle**: one new puzzle a day, the same for everyone, easy on Monday
  and hard on Sunday. Solve it on consecutive days to build a streak.
- **Stars**: one star for two marbles left, two for one marble, three for landing
  the last marble on the golden ring. Stars open new worlds and new marble skins.
- **Combos**: keep jumping with the same marble and the chain counts as a single
  move, with rising chimes.
- **Hints that actually solve**: a solver runs in a Web Worker. It shows the next
  move, or tells you the position is a dead end and rewinds you to a spot you
  can still win from.
- Unlimited undo, drag or tap to move, keyboard play, sound made on the fly with
  Web Audio, and it installs to a phone home screen and works offline.

## How to play

- Tap a marble, then tap a glowing hole (or drag the marble there).
- Jumps go straight across or straight down, over exactly one neighbour.
- You win when one marble remains. Land it on the golden ring for three stars.

## Tech

**Vite + TypeScript**, no UI framework and no runtime dependencies. Marbles are
plain CSS, motion uses the Web Animations API, particles draw on one canvas, and
game logic is covered by Vitest.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # game logic tests
npm run build      # production build in dist/
npm run preview    # serve the production build
```

## Deploy

`netlify.toml` tells Netlify to run `npm run build` and publish `dist/`. If the
site is deployed by drag and drop instead, upload the `dist/` folder.

## Structure

```
index.html          page shell
src/main.ts         routing between screens
src/game/           rules, solver, puzzle generator, levels (no DOM)
src/ui/             home, journey, play screen, sheets, marble skins
src/fx/             sound and particles
src/store.ts        saved progress (localStorage)
src/solver.worker.ts  hint solver, off the main thread
public/             icons, web manifest, service worker
```

The first version of this was one of my early JavaScript projects: one board,
plain HTML/CSS/JS. It is still in the git history.
