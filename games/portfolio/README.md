# fozziethebeat / games

Live at **https://games.fozziethebeat.com**

Playable portfolio archive for side game prototypes, organized across three dimensions:

1. **Game idea** (for example, `cozy-hakuba`)
2. **Build system** (for example, `cc` for Claude Code, `agy` for Antigravity)
3. **Version** (for example, `v0`, `v1`, `v2`, tracked independently per game and system)

Every snapshot is stored as a self-contained static build under `public/builds/<game>/<system>/<version>/`, so active game directories can continue evolving or be removed without affecting archived builds.

## Local development

```bash
cd games/portfolio
npm install
npm run dev      # http://localhost:4321
npm run build    # Type-checks and builds dist/
npm run preview  # Serves the production build locally
```

## Adding a new snapshot

### 1. Freeze the game build

From `games/portfolio/`, run the snapshot script pointing at the source game directory:

```bash
npm run snapshot -- \
  --source ../cozy-hakuba-cc \
  --game cozy-hakuba \
  --system cc \
  --version v1
```

What `npm run snapshot` does automatically:
- Builds the Vite project with `--base=/builds/<game>/<system>/<version>/` directly into `public/builds/<game>/<system>/<version>/` (without modifying the source directory).
- Rewrites any root-relative `/audio/samples/` references in the built JS bundle to the snapshot subpath.
- Copies `BUILD_LOG.md`, `DEVLOG.md`, or `README.md` (if present) into `public/builds/<game>/<system>/<version>/build-log.md`.

### 2. Add a preview screenshot (optional)

Drop a 16:10 or 16:9 gameplay screenshot into `public/previews/<game>-<system>-<version>.png` (for example, `public/previews/cozy-hakuba-cc-v1.png`).

### 3. Register the snapshot in `src/data/catalog.ts`

Update [src/data/catalog.ts](./src/data/catalog.ts) depending on what you're adding:

- **New version (`v1`, `v2`, ...) of an existing game + system**:
  Append a new `VersionSnapshot` object to the matching track's `versions` array (with `id: 'v1'`, `label: 'V1'`, `entryUrl: '/builds/<game>/<system>/v1/index.html'`, `buildLogUrl`, `previewImage`, etc.).
- **New build system (for example, `codex` or `cursor`)**:
  1. Add the system to `SYSTEMS` with its `id`, `code`, `name`, `accent`, and `accentTint`.
  2. Add a new `GameSystemTrack` to the game's `tracks` array.
- **New game idea**:
  Add a new `GameProject` entry to `GAMES` with its own `id`, `title`, `tagline`, `premise`, and `tracks`.

### 4. Verify locally

```bash
npm run build
npm run preview
```

Open `http://localhost:4321`, switch to the new Game / System / Version, click **Play**, and confirm the game boots cleanly with no missing assets.

### 5. Publish automatically

Commit the new snapshot files and `src/data/catalog.ts`, then push to `main`:

```bash
git add games/portfolio/public/builds/<game>/<system>/<version> \
        games/portfolio/public/previews \
        games/portfolio/src/data/catalog.ts
git commit -m "Archive <game> (<system> <version>)"
git push origin main
```

Vercel automatically builds `games/portfolio` and publishes to **https://games.fozziethebeat.com**.

## Deployment reference (Vercel + Cloudflare)

- **Vercel project**: `surface-data/fozziethebeat-games`
- **GitHub repo**: `fozziethebeat/kt-villa` (production branch: `main`, **Root Directory**: `games/portfolio`)
- **Build settings**: Vite via `vercel.json` (`npm run build`, output directory `dist`)
- **Cloudflare DNS**: `CNAME games -> 2b05da4c8f947ef1.vercel-dns-016.com` (Proxy disabled / DNS only)
