// Runs everything CI runs, and remembers which state of the files passed, so the same state is not checked twice.
//
//   npm run verify                      the folder as it is now
//   npm run verify -- --force           again, although this state passed before
//   node tools/verify.mjs --commit REF  exactly that commit, in a clean copy (the push hook uses this)
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPO, commitTree, exportTree, folderTree, gitPath } from './tree.mjs';

const args = process.argv.slice(2);
const ref = args.includes('--commit') ? args[args.indexOf('--commit') + 1] : null;
if (args.includes('--commit') && !ref) throw new Error('--commit needs a commit');

const listFile = gitPath('sog-verified');
const passed = () => (existsSync(listFile) ? readFileSync(listFile, 'utf8').split('\n').filter(Boolean) : []);
const remember = tree => {
  try {
    writeFileSync(listFile, [...passed().filter(id => id !== tree), tree].slice(-50).join('\n') + '\n');
  } catch {
    console.log('==> Passed. This sandbox does not let me write to .git, so the next run will check the same state again.');
  }
};

const steps = cwd => {
  // The same two scripts as the two CI jobs. Change the steps in package.json.
  for (const script of ['verify:checks', 'verify:game']) {
    const { status } = spawnSync('npm', ['run', script], { cwd, stdio: 'inherit' });
    if (status !== 0) return false;
  }
  return true;
};

const tree = ref ? commitTree(ref) : folderTree();
const name = ref ? `Commit ${ref.slice(0, 10)}` : 'This state of the files';

if (passed().includes(tree) && !args.includes('--force')) {
  console.log(`==> ${name} already passed npm run verify. Nothing to repeat (--force runs it again).`);
} else if (!ref || folderTree() === tree) {
  if (!steps(REPO)) process.exit(1);
  if (folderTree() === tree) remember(tree);
  else console.log('==> Passed, but files changed during the run, so this state is not remembered.');
} else {
  console.log(`==> The folder has changes that are not in ${ref.slice(0, 10)}. Checking a clean copy of the commit.`);
  const dir = mkdtempSync(join(tmpdir(), 'sog-verify-'));
  let ok = false;
  try {
    exportTree(ref, dir);
    ok = steps(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  if (!ok) process.exit(1);
  remember(tree);
}
