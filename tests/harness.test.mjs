// Keeps the instructions for agents true: they may only name files and commands that exist.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const read = file => readFileSync(join(root, file), 'utf8');
const inFolder = (folder, ending) => readdirSync(join(root, folder)).filter(name => name.endsWith(ending)).map(name => join(folder, name));

const skills = readdirSync(join(root, '.agents/skills'));
const docs = [
  'AGENTS.md',
  'README.md',
  '.github/copilot-instructions.md',
  ...inFolder('docs', '.md'),
  ...inFolder('story', '.md'),
  ...skills.map(name => `.agents/skills/${name}/SKILL.md`)
];
const withoutCodeBlocks = text => text.replace(/```[\s\S]*?```/g, '');

/** Folders that git ignores are made on the way and need not exist. The push hook runs this in a copy without git. */
const ignoredFolders = read('.gitignore').split('\n').filter(line => /^[^#*].*\/$/.test(line));
const ignored = path => ignoredFolders.some(folder => path.startsWith(folder));

test('every link in the documents leads to a file', () => {
  const broken = [];
  for (const doc of [...docs, ...inFolder('docs/archive', '.md')]) {
    for (const [, target] of withoutCodeBlocks(read(doc)).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|mailto:|#)/.test(target)) continue;
      const file = resolve(root, dirname(doc), target.split('#')[0]);
      // The archive may point at code that is gone. Its links to other documents have to work.
      if (doc.startsWith('docs/archive/') && !file.endsWith('.md')) continue;
      if (!existsSync(file)) broken.push(`${doc}: ${target}`);
    }
  }
  assert.deepEqual(broken, []);
});

test('every path that the documents name exists', () => {
  const missing = [];
  for (const doc of docs) {
    for (const [, code] of read(doc).matchAll(/`([^`\n]+)`/g)) {
      const path = code.trim().replace(/:\d+$/, '');
      if (!/^(\.agents|\.claude|\.githooks|\.github|assets-src|docs|pi-console|public|src|story|studio|tests|tools)\/[\w./-]*$/.test(path)) continue;
      if (!existsSync(join(root, path)) && !ignored(path)) missing.push(`${doc}: ${path}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('every command that the documents name exists', () => {
  const { scripts } = JSON.parse(read('package.json'));
  const wrong = [];
  for (const doc of docs) {
    const text = read(doc);
    for (const [, name] of text.matchAll(/npm run ([\w:-]+)/g)) if (!scripts[name]) wrong.push(`${doc}: npm run ${name}`);
    for (const [, file] of text.matchAll(/(?:python3|node|bash) (tools\/[\w/.-]+\.\w+)/g)) {
      if (!existsSync(join(root, file))) wrong.push(`${doc}: ${file}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('all agents get the same short rules', () => {
  assert.match(read('CLAUDE.md'), /^@AGENTS\.md$/m, 'Claude Code reads CLAUDE.md only, so it has to import AGENTS.md');
  const lines = read('AGENTS.md').split('\n').length;
  assert.ok(lines <= 100, `AGENTS.md has ${lines} lines. Agents read it in every session, so move details to the file they belong to`);
});

test('every skill can be found by every agent', () => {
  for (const name of skills) {
    const [, head] = /^---\n([\s\S]*?)\n---\n/.exec(read(`.agents/skills/${name}/SKILL.md`)) ?? [];
    assert.ok(head, `${name} needs a header with name and description`);
    assert.equal(/^name: (.+)$/m.exec(head)?.[1], name);
    assert.ok((/^description: (.+)$/m.exec(head)?.[1].length ?? 0) > 60, `${name}: say what it does and when to use it`);
    const link = join(root, '.claude/skills', name);
    assert.ok(existsSync(link), `Claude Code looks in .claude/skills: ln -s ../../.agents/skills/${name} .claude/skills/${name}`);
    assert.equal(realpathSync(link), realpathSync(join(root, '.agents/skills', name)));
  }
});

const gameCode = readdirSync(join(root, 'src'), { recursive: true })
  .map(name => join('src', name)).filter(name => name.endsWith('.ts') && !name.startsWith('src/studio'));

test('the game never imports from Dev Studio', () => {
  const found = [];
  for (const name of gameCode) {
    for (const [, from] of read(name).matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      if (relative(root, resolve(root, dirname(name), from)).startsWith('src/studio')) found.push(`${name}: ${from}`);
    }
  }
  assert.deepEqual(found, []);
});

test('the game avoids two calls that break it in Phaser 4', () => {
  const found = [];
  for (const name of gameCode) {
    const code = read(name).replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*/g, comment => comment.replace(/[^\n]/g, ''));
    code.split('\n').forEach((line, i) => {
      if (/\.setTintFill\(|\btweens\.killAll\(/.test(line)) found.push(`${name}:${i + 1} ${line.trim()}`);
    });
  }
  assert.deepEqual(found, [], 'docs/QUALITY_GATES.md says under "Phaser 4 traps" what to write instead');
});

test('every decision card has two or three options and one recommendation', async () => {
  const bundle = await build({
    entryPoints: [join(root, 'src/studio/decisions.ts')], loader: { '.webp': 'empty' }, format: 'esm', bundle: true, write: false
  });
  const { DECISIONS } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  const wrong = [];
  for (const { id, options } of DECISIONS) {
    const recommended = options.filter(option => option.recommended).length;
    if (options.length < 2 || options.length > 3 || recommended !== 1) wrong.push(`${id}: ${options.length} options, ${recommended} recommended`);
  }
  assert.deepEqual(wrong, []);
  assert.equal(new Set(DECISIONS.map(card => card.id)).size, DECISIONS.length, 'two cards have the same id');
});
