# fozziethebeat / games

Playable portfolio archive for side game prototypes, organized across three dimensions:

1. **Game idea** (for example, `cozy-hakuba`)
2. **Build system** (for example, `cc` for Claude Code, `agy` for Antigravity)
3. **Version** (for example, `v0`, `v1`, `v2`, tracked independently per game and system)

Every snapshot is stored as a self-contained static build under `public/builds/<game>/<system>/<version>/`, so active game directories can continue evolving or be removed without affecting archived builds.

## Local development

```bash
cd portfolio
npm install
npm run dev      # http://localhost:4321
npm run build    # Type-checks and builds dist/
npm run preview  # Serves the production build locally
```

## Archiving a new snapshot

Freeze a new version (or a new game / build system) into `public/builds/`:

```bash
npm run snapshot -- --source ../cozy-hakuba-cc --game cozy-hakuba --system cc --version v1
```

Then register the new game, system, or version entry in `src/data/catalog.ts` (and optionally drop a preview image into `public/previews/`).

## Deploying on Vercel (`games.fozziethebeat.com` with Cloudflare DNS)

1. Import this repository in Vercel and set the **Root Directory** to `portfolio`.
2. Vercel auto-detects Vite using `vercel.json` (`npm run build`, output directory `dist`).
3. In Vercel Project Settings -> **Domains**, add `games.fozziethebeat.com`.
4. In Cloudflare DNS for `fozziethebeat.com`, create a `CNAME` record:
   - **Name**: `games`
   - **Target**: `cname.vercel-dns.com` (or the exact CNAME target Vercel displays)
   - **Proxy status**: DNS only (grey cloud) while Vercel issues the TLS certificate (you can keep it DNS only for Vercel Edge, or switch to Full Strict SSL if you prefer Cloudflare proxy).
