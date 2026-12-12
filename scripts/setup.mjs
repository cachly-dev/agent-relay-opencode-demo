#!/usr/bin/env node
// npm run setup -- <demo key>
// Writes .mcp.json (Claude Code) and opencode.json (OpenCode) from the two example files.
// Both are git-ignored, so the key never shows up in git status, a diff or a handoff.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { report, resetBrain } from './reset.mjs';

const PLACEHOLDER = 'PASTE_DEMO_KEY_FROM_SHARED_GIST';
const key = (process.argv[2] ?? process.env.CACHLY_DEMO_KEY ?? '').trim();
if (!/^cky_(trial|live)_[A-Za-z0-9]{16,}$/.test(key)) {
  console.error('Usage: npm run setup -- <demo key>   (the key starts with cky_trial_)');
  process.exit(1);
}

for (const [example, target] of [
  ['.mcp.example.json', '.mcp.json'],
  ['opencode.example.json', 'opencode.json'],
]) {
  const text = readFileSync(example, 'utf8');
  if (!text.includes(PLACEHOLDER)) throw new Error(`${example} has no ${PLACEHOLDER}`);
  writeFileSync(target, text.replaceAll(PLACEHOLDER, key), { mode: 0o600 });
  try {
    execFileSync('git', ['check-ignore', '-q', target]);
  } catch {
    throw new Error(`${target} is not git-ignored; check .gitignore`);
  }
  console.log(`Wrote ${target}`);
}

// Download the cachly MCP server once now, so the first tool call in the recording is fast.
const server = JSON.parse(readFileSync('.mcp.json', 'utf8')).mcpServers.cachly;
spawnSync(server.command, [...server.args, '--version'], { stdio: 'ignore', shell: process.platform === 'win32' });

try {
  process.exitCode = report(await resetBrain()) ? 0 : 1;
} catch (error) {
  console.error(`The configs are written, but the demo Brain did not answer: ${error.message}`);
  process.exitCode = 1;
}
