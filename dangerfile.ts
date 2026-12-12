import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { danger, fail, warn } from 'danger';

const { modified_files: modified, created_files: created } = danger.git;
const touched = [...modified, ...created];

async function checkShrinkOnlyAllowlist() {
  if (!modified.includes('biome.json')) return;
  const diff = await danger.git.diffForFile('biome.json');
  if (!diff?.added || diff.added.includes('"noRestrictedImports"')) return;
  const addedExclusions = diff.added
    .split('\n')
    .filter(line => /^\+\s*"!src\/app\//.test(line) && !line.includes('!src/app/api/**'));
  if (addedExclusions.length > 0) {
    fail(
      `The \`biome.json\` guardrail allowlist is shrink-only. Remove new exclusions and fix the root cause instead:\n${addedExclusions.join('\n')}`,
    );
  }
}

async function checkWorkaroundComments() {
  const srcFiles = touched.filter(file => /^src\/.*\.(ts|tsx|js|jsx)$/.test(file));
  const pattern =
    /\b(biome-ignore|eslint-disable|@ts-ignore|@ts-nocheck)\b|\/\/\s*(hack|workaround)\b/i;
  const hits: string[] = [];

  for (const file of srcFiles) {
    let added = '';
    if (created.includes(file)) {
      try {
        added = readFileSync(file, 'utf8');
      } catch {
        continue;
      }
    } else {
      const diff = await danger.git.diffForFile(file);
      added = diff?.added ?? '';
    }
    if (!added) continue;
    for (const line of added.split('\n')) {
      if (pattern.test(line)) {
        hits.push(`- \`${file}\`: \`${line.replace(/^\+/, '').trim()}\``);
      }
    }
  }

  if (hits.length > 0) {
    warn(
      `Workaround comments or lint suppressions added — prefer fixing the root cause or encoding a check:\n${hits.slice(0, 10).join('\n')}`,
    );
  }
}

function checkUiTests() {
  const uiChanged = touched.some(
    file =>
      /^(src\/app|src\/components)\/.*\.tsx$/.test(file) &&
      !file.includes('.test.') &&
      !file.includes('.spec.'),
  );
  const testsChanged = touched.some(
    file => /\.(test|spec)\.(ts|tsx|js|jsx)$/.test(file) || file.startsWith('tests/'),
  );
  if (uiChanged && !testsChanged) {
    warn(
      'UI files under `src/app/` or `src/components/` changed without accompanying test updates.',
    );
  }
}

function checkLockfileSync() {
  if (modified.includes('package.json') && !modified.includes('pnpm-lock.yaml')) {
    warn('`package.json` changed without updating `pnpm-lock.yaml`.');
  }
}

function checkNewDeadFiles() {
  const newSrcFiles = created.filter(
    file =>
      /^src\/.*\.(ts|tsx|js|jsx)$/.test(file) &&
      !file.includes('.test.') &&
      !file.includes('.spec.'),
  );
  if (newSrcFiles.length === 0) return;

  try {
    const output = execFileSync(
      'pnpm',
      ['exec', 'knip', '--include', 'files', '--reporter', 'json', '--no-exit-code'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const report = JSON.parse(output) as { files?: string[] };
    const unusedNew = newSrcFiles.filter(file => report.files?.includes(file));
    if (unusedNew.length > 0) {
      warn(
        `Newly added file(s) appear unused according to \`knip\`:\n${unusedNew.map(f => `- \`${f}\``).join('\n')}`,
      );
    }
  } catch {
    // Non-fatal if knip cannot run in this environment.
  }
}

async function run() {
  await checkShrinkOnlyAllowlist();
  await checkWorkaroundComments();
  checkUiTests();
  checkLockfileSync();
  checkNewDeadFiles();
}

void run();
