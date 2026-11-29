// Tumbleyard — the entrypoint.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json there with the kit's buildDossier.
// It writes nowhere else: the repository is read-only when graded, and
// the output directory is the only writable place.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(new URL('./main.ts', import.meta.url)));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The gate's caps, from the competition rules: the dossier text is capped
// at 160 KiB, at most 4 screenshots of 256 KiB each, game/ at most 993
// entries and 48 MiB, paths at most 1,000 bytes.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): number {
  const from = join(repoRoot, name);
  const to = join(outDir, name);
  if (!existsSync(from)) throw new Error(`main.ts: missing ${name}/ in the repository`);
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
  return countEntries(to);
}

// Files and directories under a copied tree, for the run log.
function countEntries(dir: string): number {
  let n = 0;
  for (const entry of readdirSync(dir)) {
    n++;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) n += countEntries(path);
  }
  return n;
}

mkdirSync(outDir, { recursive: true });
const gameEntries = copyTree('game');
const shotEntries = copyTree('screenshots');

const dossier = buildDossier(outDir, caps);
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
console.log(`copied ${gameEntries} game entries and ${shotEntries} screenshots`);
