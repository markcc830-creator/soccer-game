// main.ts — Street Strikers' hand-in program (Node 22, standard library only).
//
// It copies the game and its screenshots into the output directory and
// writes the dossier the judge reads, using the kit's buildDossier:
//
//   node main.ts                      (the grader runs it with /output)
//   MAKEFUN_OUTPUT_DIR=out node main.ts   (outside the grader)
//
// The output is deterministic: the same repository always writes the same
// bytes, so running it twice produces a byte-identical dossier.json.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)));
const OUTPUT = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

// The gate's caps, exactly as the competition states them.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function listFiles(dir, base) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) out.push(...listFiles(path, join(base, name)));
    else if (st.isFile()) out.push(join(base, name));
  }
  return out;
}

function main() {
  const gameDir = join(REPO, 'game');
  const shotsDir = join(REPO, 'screenshots');
  if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
    throw new Error('game/ is missing: the repository must hold the playable game');
  }
  if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
    throw new Error('screenshots/ is missing: the repository must hold 3 or 4 screenshots');
  }

  mkdirSync(OUTPUT, { recursive: true });
  // Copy the game and its screenshots, preserving the tree, no symlinks.
  cpSync(gameDir, join(OUTPUT, 'game'), { recursive: true, dereference: false });
  cpSync(shotsDir, join(OUTPUT, 'screenshots'), { recursive: true, dereference: false });

  // The dossier the judge reads, written by the kit's own library.
  const dossier = buildDossier(OUTPUT, DOSSIER_CAPS);
  writeFileSync(join(OUTPUT, 'dossier.json'), dossier);

  // A short build summary on stdout, for the log.
  const gameFiles = listFiles(join(OUTPUT, 'game'), 'game');
  const shotFiles = listFiles(join(OUTPUT, 'screenshots'), 'screenshots');
  const dossierBytes = Buffer.from(dossier, 'utf8');
  console.log(`Street Strikers — hand-in complete (${basename(OUTPUT)})`);
  console.log(`  game files: ${gameFiles.length} (${gameFiles.join(', ')})`);
  console.log(`  screenshots: ${shotFiles.length} (${shotFiles.join(', ')})`);
  console.log(`  dossier.json: ${dossierBytes.length} bytes, sha256 ${sha256(dossierBytes)}`);
  console.log(`  game/index.html sha256 ${sha256(readFileSync(join(OUTPUT, 'game', 'index.html')))}`);
}

main();
