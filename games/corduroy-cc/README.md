# Corduroy (corduroy-cc)

A roguelike about grooming ski slopes overnight. Design: [DESIGN_DOC.md](DESIGN_DOC.md).
History: [BUILD_LOG.md](BUILD_LOG.md). Currently **M1**: single nights on generated green, blue and black
slopes, with weather, guest mess and snow that needs time to set.

```bash
npm install
npm run dev        # http://localhost:5174
npm test           # simulation and balance tests, including the driving bots
npm run test:e2e   # keyboard playthroughs; screenshots land in test-results/shots/
npm run build
```

| Key | Action |
|---|---|
| W S / ↑ ↓ | Drive, reverse |
| A D / ← → | Steer (pivots on the spot when stopped) |
| Space | Blade up or down |
| Shift | Tiller up or down |
| Tab | Map; pauses the clock (Enter finishes early, R restarts) |
| G | Show or hide the stripe guide |
| M | Mute |

New players start in four short lessons. On the first screen, 1 2 3 skips to a green, blue or black night, N picks another
slope and L opens the lessons.

URL options, combinable: `?seed=7`, `?grade=black` (or `race`, the size test), `?weather=thaw,freeze,fog`, or `?lesson=1` to `4`.
Weather kinds: clear, cloud, snow, wind, thaw, freeze, fog.

Tuning lives in `content/*.json`. Rules are in `src/sim` (no Phaser), drawing in `src/render` and `src/scenes`.

Dev console: `__corduroy.summary()`, `bot('plan')` or `bot('rows')` (a bot drives; `bot(null)` hands back), `forward(60)` (skip ahead 60 s).
