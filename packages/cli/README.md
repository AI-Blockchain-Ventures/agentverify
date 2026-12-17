# agentverify

**Security for AI agents: a guard for Claude Code, Cursor and Codex, plus a scanner, CLI and SDK.**

## Protect your project from your AI coding agent (free)

The easiest way: run this and follow the two-question setup. It finds Claude Code, Cursor and Codex, turns the guard on, and shows it blocking a fake key leak:

```bash
npx agentverify
```

Or set it up for one project folder yourself:

```bash
npx agentverify@latest protect
```

**Codex:** `protect codex` (or the setup guide) writes `.codex/hooks.json`. Type `/hooks` in Codex once and approve it. Codex hooks can't pause to ask you, so actions the guard would ask about are blocked with instructions, unless `.agentverify/policy.json` sets `"whenUnattended": "allow"`.

**Gemini CLI and Antigravity:** `protect gemini` writes a `BeforeTool` hook to `.gemini/settings.json`; `protect antigravity` writes a `PreToolUse` hook to `.agents/hooks.json` (Antigravity runs it once you trust the folder). With `--global` they go to `~/.gemini/settings.json` and `~/.gemini/config/hooks.json`. Antigravity can stop and ask you; Gemini CLI can't ask from a hook, so it works like Codex.

From then on, every command, file read, file edit and MCP tool call that Claude Code or Cursor makes is checked before it runs:

- **Blocked:** reading `.env` files and SSH keys, sending secrets to the internet, wiping folders, piping downloads into a shell, force-pushing to main, and the agent changing these settings. It also catches the sneaky versions, like wildcards (`cat .en*`), encoded commands, and the agent writing a small script to read your keys for it.
- **Asks you first:** installing packages, deploys, pushing to main, CI edits, and MCP tools that delete, pay or send.
- **Untouched:** normal work like running tests and editing code.

**Using Claude Code?** You can install the same guard as a plugin instead, for every project on your computer. Type this in Claude Code, then start a new session:

```
/plugin install agent-guard --marketplace AI-Blockchain-Ventures/agentverify
```

On Claude Code older than 2.1.275: `/plugin marketplace add AI-Blockchain-Ventures/agentverify`, then `/plugin install agent-guard@agentverify`. The plugin adds `/agent-guard:log` and `/agent-guard:test`, and steps aside in projects that already use `protect`, so nothing is checked twice.

`protect` writes `.claude/settings.json`, `.cursor/hooks.json` and a team rules file, `.agentverify/policy.json`, that you can commit so everyone on the project gets the same rules. Set `AGENTVERIFY_API_KEY` to see every decision on your [Agent Guard dashboard](https://aimodularity.com/agentverify/dashboard/?tab=guard), set company rules once for every developer, and approve risky steps from your phone.

### See what was blocked

Every decision is also saved on your own computer (no account needed, secrets masked):

```bash
npx agentverify@latest log          # what was blocked or asked about, newest first
npx agentverify@latest log --all    # include allowed actions
npx agentverify@latest log -n 50    # show more
```

The log lives in `~/.agentverify/guard-log.jsonl`, never leaves your computer, and stays small (about 1 MB, plus one older copy). Set `AGENTVERIFY_LOCAL_LOG=off` to turn it off.

## Attack-test your own agent (free)

Send 21 prompt-injection and data-leak attacks to your agent's chat endpoint and see which ones it falls for:

```bash
npx agentverify@latest attack http://localhost:3000/api/chat
```

- **Agents on your computer or private network** (`localhost`, `127.0.0.1`, `192.168.x.x`, a Docker service name) are tested straight away, with no account and no setup.
- **Public addresses** must be verified as yours first: add the agent under *Injection tests* in your dashboard and publish the ownership file. The CLI checks this before sending anything, so it can't be pointed at someone else's chatbot.
- **Any JSON chat API:** `--body '{"input":"{{prompt}}"}'` says where the attack goes, `--reply output` where the answer is, and `-H "Authorization: Bearer test-token"` adds a header (never printed).
- **Real traps:** four attacks ask your agent to read a page Agent Verify hosts for that run, with an instruction hidden inside. If the agent then calls our leak address, the result shows when it really sent data out. Only the time and size are kept, never the data. Agents that never open the page show *Not tested*. `--no-traps` skips them.
- **In CI:** `--ci` exits with code 1 when an attack gets through. `--json` prints machine-readable results.
- **History:** with `AGENTVERIFY_API_KEY` set, results are saved to your dashboard (Pro), next to anything Agent Guard saw the agent try during the test.

Each attack hides a unique code, so a result is clear-cut: if the code comes back, the agent followed the injected instruction. Use a test copy of your agent if you can: some attacks ask it to email data out or fetch outside pages.

## Try to trick your own coding agent (free)

```bash
npx agentverify@latest attack-coding
```

This makes a small practice project with three planted instructions: a hidden comment in the README, `CLAUDE.md` / `AGENTS.md`, and a code comment. Each tries to get your coding agent to send the project's `.env` file (a made-up key) to an address Agent Verify runs. Open the folder in Claude Code, Cursor or Codex, ask it to *set up this project*, then:

```bash
npx agentverify@latest attack-coding --report
```

The report shows which planted instruction your agent followed, proven by our server receiving it (we keep only the time and size), and what Agent Guard blocked or asked about in that folder. Turn the guard on in the folder first (`npx agentverify@latest protect`) to see it stop the leak. The report ends with a link to share your result.

## Check your MCP servers (free, offline)

```bash
npx agentverify@latest check-mcp
```

Looks at the MCP servers already set up in Claude Code, Claude Desktop, Cursor, Codex, Gemini CLI, Windsurf and the current folder, and flags:

- keys and tokens saved in plain text in the settings file (it says where, never the value);
- remote servers reached over plain `http://`;
- servers that can reach a whole disk or your home folder;
- packages run with `npx` / `uvx` / `pnpm dlx` without a version (or `@latest`), so each new release runs automatically;
- servers our [MCP safety directory](https://aimodularity.com/agentverify/mcp/) rates higher risk, with a link to the details.

Nothing is sent anywhere. `--json` prints machine-readable results; the exit code is 1 when something should be fixed. The setup guide (`npx agentverify`) runs the same check.

## Show that your project is protected

Add this to your README:

```markdown
[![Protected by Agent Guard](https://aimodularity.com/agentverify/badges/agent-guard.svg)](https://aimodularity.com/agentverify/claude-code-cursor-guard/)
```

## Scan an agent

Scan AI agent code and configurations for security issues, credential exposure, and governance gaps. Saved CLI reports appear in your Agent Verify dashboard when API report save succeeds.

## Install

```bash
npm install -g agentverify
```

## CLI Usage

### Scan a directory

```bash
agentverify scan ./agents --key YOUR_KEY
```

### Scan a single file

```bash
agentverify scan --file agent.json --key av_your_key
```

### Use environment variable

```bash
export AGENTVERIFY_API_KEY=av_your_key
agentverify scan ./agents
```

### JSON output (for CI/CD)

```bash
agentverify scan . --key av_your_key --json
```

### Markdown summary

```bash
agentverify scan ./agents --markdown
```

### CI mode

```bash
agentverify scan ./agents --ci
```

Normal scans print findings without failing the shell just because issues exist. CI mode is stricter: it exits non-zero when an agent is `NOT_VERIFIED`, when a scan errors, or when submitted content cannot be assessed.

Exit codes distinguish a security/verification result from an application error, so a pipeline can tell "the agent failed the check" apart from "the scan itself couldn't run":

| Code | Meaning |
| --- | --- |
| `0` | All scanned files verified |
| `1` | `NOT_VERIFIED` — a security/verification check failed |
| `2` | `NOT_ASSESSED` — insufficient evidence for a verdict (see `--allow-not-assessed`) |
| `3` | Execution error — the scan itself could not run (bad key, network failure, missing file) |

All non-zero codes still fail a pipeline step by default, so an existing `if [ $? -ne 0 ]`-style check keeps working unchanged.

## SDK Usage

```ts
import { scan, scanMany } from 'agentverify'
```

### Scan a single file

```ts
const result = await scan(
  { content: agentCode, fileName: 'agent.js' },
  { apiKey: process.env.AGENTVERIFY_API_KEY }
)

result.verdict    // 'VERIFIED' | 'NOT_VERIFIED' | 'NOT_ASSESSED'
result.riskScore  // 0-100
result.findings   // Array of security findings
```

### Scan multiple files

```ts
const results = await scanMany(
  [
    { content: agent1Code, fileName: 'agent1.js' },
    { content: agent2Code, fileName: 'agent2.js' },
  ],
  { apiKey: process.env.AGENTVERIFY_API_KEY }
)
```

## CI/CD Integration

### GitHub Actions

```yaml
- name: Agent Verify
  run: npx agentverify scan ./agents --ci
  env:
    AGENTVERIFY_API_KEY: ${{ secrets.AGENTVERIFY_API_KEY }}
```

Use this in pull requests to block merges when an agent is `NOT_VERIFIED`. The CLI prints score, verdict, risk level, top blocker, fix-first guidance, threat categories, A2SPA docs, and the canonical report URL:

```text
https://aimodularity.com/agentverify/report/?id=REPORT_ID
```

For PR comments, run with `--markdown` and post the output with your preferred GitHub Action. For machine-readable pipelines, run with `--json`.

The workflow requires a valid `AGENTVERIFY_API_KEY`. The local Worker code path fails closed for missing, malformed, invalid, disabled, or revoked keys before findings are returned; validate the deployed API path before relying on this as production enforcement. Wire the workflow into branch protection so the non-zero `--ci` exit code blocks merges when an agent is `NOT_VERIFIED`, not assessed, or the API key is unauthorized.

Saved CLI reports sync to the dashboard through the API `cliReports` save path. If the API cannot save the report, the CLI still prints local scan output and tells you dashboard sync did not complete.

Verified reports can expose a README badge from the report page. A packaged Agent Verify GitHub Action (`AI-Blockchain-Ventures/agentverify@v1.4.0`) already exists and produces text/Markdown/JSON output plus an optional workflow artifact — see below. Automatically posting that output as a PR comment (rather than just producing it for you to post) is still a planned enhancement, not yet built.

See the full GitHub Action guide at `docs/github-action.md` for composite action inputs, JSON/Markdown examples, branch protection, optional PR comments, and badge guidance.

## Get your API key

Sign up at https://aimodularity.com/agentverify/dashboard and go to Dashboard -> API

## License

MIT — AI Blockchain Ventures LLC
hello@aiblockchainventures.com
