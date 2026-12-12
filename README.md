# Agent Relay demo: Claude Code to OpenCode, with memory

A tiny webhook queue worker with one open task (`TASK.md`) and one planted trap.
The demo shows that the second agent knows about the trap before it writes a line, because a lesson from an earlier session lives in a cachly Brain.

Clone and record. No signup needed: `.mcp.json` (Claude Code) and `opencode.json` (OpenCode) already point to a demo Brain.

## Setup (once, before recording)

```bash
git clone https://github.com/cachly-dev/agent-relay-opencode-demo
cd agent-relay-opencode-demo
npm install
npm test            # 3 tests fail: the task is open
npx -y @cachly-dev/mcp-server@latest --version   # warms the npx cache, so the first tool call is fast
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

## Record a second take

```bash
git restore src/worker.ts
rm -rf .relay
```

## About the demo key

The key in the two config files is a throwaway key for a demo Brain with synthetic lessons. It is public on purpose. Do not store anything private in it, and do not run `claim` on it.

For your own projects, get your own free Brain:

```bash
npx @cachly-dev/mcp-server@latest autopilot
```

## Good to know

`src/db.ts` is a small in-memory stand-in for PostgreSQL row locks. It raises `40P01` on a wait cycle, so the demo needs no database.
