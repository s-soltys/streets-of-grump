// What the files of the repository look like right now, and a clean copy of any commit.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Git sets GIT_DIR and friends for its hooks. They would point every git call at the wrong place. */
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));

const git = (args, options = {}) =>
  execFileSync('git', args, { cwd: REPO, env, encoding: 'utf8', maxBuffer: 1 << 28, ...options });

export const gitPath = name => resolve(REPO, git(['rev-parse', '--git-path', name]).trim());

/**
 * One id for the content of the folder, new files included and ignored files left out.
 * Everything git writes for it goes to a temporary folder: Codex may not write to `.git` in its sandbox.
 */
export function folderTree() {
  const dir = mkdtempSync(join(tmpdir(), 'sog-index-'));
  try {
    const index = join(dir, 'index');
    if (existsSync(gitPath('index'))) copyFileSync(gitPath('index'), index);
    const objects = join(dir, 'objects');
    mkdirSync(objects);
    const options = { env: { ...env, GIT_INDEX_FILE: index, GIT_OBJECT_DIRECTORY: objects, GIT_ALTERNATE_OBJECT_DIRECTORIES: gitPath('objects') } };
    git(['add', '-A'], options);
    return git(['write-tree'], options).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The same kind of id for a commit, so both can be compared. */
export const commitTree = ref => git(['rev-parse', '--verify', '--quiet', `${ref}^{tree}`]).trim();

/** Writes the files of a commit or tree to `dir` and lends it the installed packages. */
export function exportTree(ref, dir) {
  mkdirSync(dir, { recursive: true });
  const archive = execFileSync('git', ['archive', '--format=tar', ref], { cwd: REPO, env, maxBuffer: 1 << 30 });
  execFileSync('tar', ['-xf', '-', '-C', dir], { input: archive });
  symlinkSync(join(REPO, 'node_modules'), join(dir, 'node_modules'));
}
