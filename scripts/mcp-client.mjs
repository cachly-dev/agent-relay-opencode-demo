// A tiny MCP client over stdio, used by setup and reset.
// It starts the cachly server exactly as .mcp.json describes it.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

export function readDemoConfig() {
  let config;
  try {
    config = JSON.parse(readFileSync('.mcp.json', 'utf8'));
  } catch {
    throw new Error('.mcp.json is missing. Run `npm run setup -- <demo key>` first.');
  }
  const server = config.mcpServers?.cachly;
  if (!server?.env?.CACHLY_JWT || server.env.CACHLY_JWT.startsWith('PASTE_')) {
    throw new Error('.mcp.json has no demo key. Run `npm run setup -- <demo key>` first.');
  }
  return server;
}

export async function connect(server, extraEnv = {}) {
  const child = spawn(server.command, server.args, {
    env: { ...process.env, ...server.env, ...extraEnv },
    stdio: ['pipe', 'pipe', 'ignore'],
    shell: process.platform === 'win32',
    // Own process group, so kill() reaches npx and the server it starts.
    detached: process.platform !== 'win32',
  });
  const pending = new Map();
  let buffer = '';
  let nextId = 1;
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, end).trim();
      buffer = buffer.slice(end + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue;
      }
      if (message.method) {
        // A request from the server (for example roots/list): this client offers none.
        if (message.id !== undefined) {
          child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: message.id, error: { code: -32601, message: 'not supported' } }) + '\n');
        }
        continue;
      }
      const done = pending.get(message.id);
      if (done) {
        pending.delete(message.id);
        done(message);
      }
    }
  });
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => reject(new Error(`${method} took longer than 90 s`)), 90_000);
      pending.set(id, (message) => {
        clearTimeout(timer);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });

  await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'agent-relay-opencode-demo', version: '1.0.0' },
  });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  return {
    async call(name, args = {}) {
      for (let attempt = 1; ; attempt++) {
        try {
          const result = await request('tools/call', { name, arguments: args });
          const text = (result.content ?? []).map((part) => part.text ?? '').join('\n');
          if (result.isError) throw new Error(text);
          return text;
        } catch (error) {
          // The cachly API allows 120 requests a minute per address. After a burst, wait and retry.
          if (attempt >= 4 || !/\b429\b|too many requests/i.test(error.message)) throw error;
          console.log('The demo Brain asks to slow down (429). Waiting 20 s ...');
          await new Promise((resolve) => setTimeout(resolve, 20_000));
        }
      }
    },
    // Raw cache operations of the demo Brain, through the server's cachly_tool.
    async keys(pattern) {
      const text = await this.call('cachly_tool', { tool: 'cache_keys', arguments: { pattern, count: 500 } });
      return [...text.matchAll(/^\s+• `([^`]+)`$/gm)].map((match) => match[1]);
    },
    async del(keys) {
      for (let i = 0; i < keys.length; i += 100) {
        await this.call('cachly_tool', { tool: 'cache_delete', arguments: { keys: keys.slice(i, i + 100) } });
      }
    },
    // SIGKILL on purpose: a normal exit makes the server write an
    // "Auto-ended after N tool calls" session, which would show up in the next briefing.
    kill() {
      try {
        if (process.platform === 'win32') child.kill('SIGKILL');
        else process.kill(-child.pid, 'SIGKILL');
      } catch {
        // already gone
      }
    },
  };
}
