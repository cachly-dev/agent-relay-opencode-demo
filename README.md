# Agent Relay demo: Claude Code to OpenCode, with memory

A tiny webhook queue worker with one open task (`TASK.md`) and one planted trap.
The demo shows that the second agent knows about the trap before it writes a line, because a lesson from an earlier session lives in a cachly Brain.

No signup needed: one setup command points Claude Code (`.mcp.json`) and OpenCode (`opencode.json`) to a demo Brain.

## Setup (once, before recording)

```bash
git clone https://github.com/cachly-dev/agent-relay-opencode-demo
cd agent-relay-opencode-demo
npm install
npm run setup -- <demo key>   # the key comes with the invitation to record
npm test                      # 3 tests fail on purpose: the task is still open
```

`npm run setup` writes `.mcp.json` and `opencode.json` from the two example files and downloads the cachly MCP server once, so the first tool call in the recording is fast.
Both files are git-ignored, so `git status` stays clean and the key never appears in a diff or in `.relay/handoff.md`.
The setup ends with a check like this:

```
Repository: clean (git status shows no changes)
Tests:      3 of 3 fail (expected: 3 of 3, the task is open)
Demo Brain: 18 lessons (expected: 18)
Ready to record.
```

You need Node 20 or newer, Claude Code, OpenCode and [Agent Relay](https://github.com/YoussofAshraf/omarchy-agent-relay).

## The 60 second script

**1. Start in Claude Code (0 to 15 s)**

Run `claude`, approve the `cachly` MCP server, and type:

```
Read TASK.md, src/worker.ts and the tests. Tell me in three lines what has to be built. Do not edit anything and do not call memory tools yet.
```

**2. Hand off with Agent Relay (15 to 25 s)**

Click the bar icon, or run this from your Agent Relay clone:

```bash
bin/agent-relay handoff --from claude --to opencode --memory cachly \
  --dir /path/to/agent-relay-opencode-demo \
  --note "Task: batch retry for failed webhook jobs. Call session_start with this task as focus, then smart_recall before your first edit."
```

**3. OpenCode skips the trap (25 to 45 s)**

OpenCode calls `session_start(focus="batch retry for failed webhook jobs")`.
The briefing shows the lesson from the earlier session. OpenCode builds it the right way, and `npm test` goes green.

**4. OpenCode records what it learned (45 to 60 s)**

```
Store what you learned with learn_from_attempts, then call session_end.
```

The next agent, in any tool, starts with that lesson too.

## Record another take

```bash
npm run reset
```

This puts the repository back to the published commit, deletes `.relay`, and removes every lesson and session the last take added to the demo Brain.
It ends with the same check as the setup.

## About the demo key

The demo key opens a throwaway demo Brain with synthetic lessons. Do not store anything private in it, and do not run `claim` on it.

For your own projects, get your own free Brain:

```bash
npx @cachly-dev/mcp-server@latest autopilot
```

## Good to know

`src/db.ts` is a small in-memory stand-in for PostgreSQL row locks. It raises `40P01` on a wait cycle, so the demo needs no database.
