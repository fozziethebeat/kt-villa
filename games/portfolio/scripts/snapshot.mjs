#!/usr/bin/env node
/**
 * Freezes a Vite-based game directory into a self-contained static snapshot inside
 * portfolio/public/builds/<game>/<system>/<version>/.
 *
 * Usage:
 *   npm run snapshot -- --source ../cozy-hakuba-cc --game cozy-hakuba --system cc --version v1
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const portfolioRoot = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key.startsWith('--') && i + 1 < argv.length) {
      args[key.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

const { source, game, system, version } = parseArgs(process.argv.slice(2));
if (!source || !game || !system || !version) {
  console.error(
    'Usage: npm run snapshot -- --source <dir> --game <slug> --system <code: cc|agy|...> --version <v0|v1|...>',
  );
  process.exit(1);
}

const sourceDir = path.resolve(portfolioRoot, source);
if (!fs.existsSync(sourceDir)) {
  console.error(`Source directory does not exist: ${sourceDir}`);
  process.exit(1);
}

const baseUrl = `/builds/${game}/${system}/${version}/`;
const outDir = path.join(portfolioRoot, 'public', 'builds', game, system, version);
fs.mkdirSync(outDir, { recursive: true });

console.log(`Building snapshot from ${sourceDir}`);
console.log(`  Base URL: ${baseUrl}`);
console.log(`  Output:   ${outDir}`);

execFileSync(
  'npx',
  ['vite', 'build', `--base=${baseUrl}`, `--outDir=${outDir}`, '--emptyOutDir'],
  { cwd: sourceDir, stdio: 'inherit' },
);

// Rewrite root-relative /audio/samples/ references inside built JS bundles if present
const assetsDir = path.join(outDir, 'assets');
if (fs.existsSync(assetsDir)) {
  for (const file of fs.readdirSync(assetsDir)) {
    if (!file.endsWith('.js')) continue;
    const filePath = path.join(assetsDir, file);
    const content = fs.readFileSync(filePath, 'utf8');
    if (content.includes('/audio/samples/')) {
      const updated = content.replaceAll('/audio/samples/', `${baseUrl}audio/samples/`);
      fs.writeFileSync(filePath, updated);
      console.log(`  Patched /audio/samples/ in ${file}`);
    }
  }
}

// Copy build log if present
for (const candidate of ['BUILD_LOG.md', 'DEVLOG.md', 'README.md']) {
  const srcLog = path.join(sourceDir, candidate);
  if (fs.existsSync(srcLog)) {
    fs.copyFileSync(srcLog, path.join(outDir, 'build-log.md'));
    console.log(`  Archived ${candidate} -> build-log.md`);
    break;
  }
}

console.log('\nSnapshot complete! Next, add an entry for this version in src/data/catalog.ts.');
