#!/usr/bin/env node
// npm run reset: puts the repository and the demo Brain back to where a take starts.
// - repository: the published commit, no .relay folder (node_modules and the two configs stay)
// - demo Brain: the 18 starting lessons, no lessons or sessions from earlier takes
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { connect, readDemoConfig } from './mcp-client.mjs';

const { seedTopics, seedTags } = JSON.parse(readFileSync(new URL('./demo-brain.json', import.meta.url), 'utf8'));
const seedNodes = [...seedTopics, ...seedTags.map((tag) => `tag:${tag}`)];

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

export function resetRepository() {
  let start;
  try {
    start = git('rev-parse', '--verify', '-q', 'origin/main');
  } catch {
    start = git('rev-parse', 'HEAD');
  }
  git('reset', '-q', '--hard', start);
  git('clean', '-fdq');
  rmSync('.relay', { recursive: true, force: true });
}

// True for a key that belongs to one of the starting lessons, or is no lesson data at all.
export function keepKey(key) {
  let match;
  if ((match = key.match(/^cachly:lesson:[a-z0-9]+:(.+)$/))) return seedTopics.includes(match[1]);
  if ((match = key.match(/^cachly:lessons:(.+)$/))) return seedTopics.includes(match[1]);
  if ((match = key.match(/^cachly:ckg:(?:node|idx:from|idx:to):(.+)$/))) return seedNodes.includes(match[1]);
  if ((match = key.match(/^cachly:ckg:edge:(.+)$/))) {
    // <from>:<relation>:<to>
    return seedNodes.some((from) =>
      seedNodes.some((to) => {
        if (!match[1].startsWith(`${from}:`) || !match[1].endsWith(`:${to}`)) return false;
        const relation = match[1].slice(from.length + 1, match[1].length - to.length - 1);
        return /^[a-z-]+$/.test(relation);
      }),
    );
  }
  return true;
}

export async function resetBrain() {
  // No project indexing for this short maintenance connection.
  const brain = await connect(readDemoConfig(), { CACHLY_AUTO_INDEX: 'false' });
  try {
    const keys = await brain.keys('cachly:*');
    const topics = keys.filter((key) => key.startsWith('cachly:lesson:best:')).map((key) => key.slice(19));
    const removed = topics.filter((topic) => !seedTopics.includes(topic));
    const missing = seedTopics.filter((topic) => !topics.includes(topic));
    await brain.del(keys.filter((key) => /^cachly:(lesson|lessons|ckg):/.test(key) && !keepKey(key)));
    // Sessions and saved context last: this connection opened a session of its own.
    const sessionKeys = [...(await brain.keys('cachly:session:*')), ...(await brain.keys('cachly:ctx:*'))];
    await brain.del(sessionKeys);
    const after = (await brain.keys('cachly:lesson:best:*')).length;
    return { lessons: after, removed, missing, truncated: keys.length >= 500 };
  } finally {
    brain.kill();
  }
}

export function testSummary() {
  // The same tests as npm test, with the TAP reporter: its summary lines look the same on every Node version.
  const run = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-reporter=tap', 'test/worker.test.ts'], { encoding: 'utf8' });
  const count = (name) => Number((run.stdout.match(new RegExp(`^# ${name} (\\d+)$`, 'm')) ?? [])[1] ?? NaN);
  return { pass: count('pass'), fail: count('fail') };
}

export function report(brain) {
  const tests = testSummary();
  const dirty = git('status', '--porcelain');
  console.log(`Repository: ${dirty ? `NOT clean:\n${dirty}` : 'clean (git status shows no changes)'}`);
  console.log(`Tests:      ${tests.fail} of ${tests.pass + tests.fail} fail (expected: 3 of 3, the task is open)`);
  console.log(`Demo Brain: ${brain.lessons} lessons (expected: ${seedTopics.length})`);
  if (brain.removed.length) console.log(`            removed from the last take: ${brain.removed.join(', ')}`);
  if (brain.missing.length) console.log(`            MISSING starting lessons: ${brain.missing.join(', ')}`);
  if (brain.truncated) console.log('            the Brain has more than 500 keys; run npm run reset again');
  const ok = !dirty && tests.fail === 3 && tests.pass === 0 && brain.lessons === seedTopics.length && !brain.missing.length;
  console.log(ok ? 'Ready to record.' : 'Not ready yet, see above.');
  return ok;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    resetRepository();
    process.exitCode = report(await resetBrain()) ? 0 : 1;
  } catch (error) {
    console.error(`Reset failed: ${error.message}`);
    process.exitCode = 1;
  }
}
