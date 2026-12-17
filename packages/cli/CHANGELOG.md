# Changelog

All notable changes to the `agentverify` CLI/SDK package are documented here.

## [2.5.0] - 2026-12-16

### Added
- **Setup guide:** plain `npx agentverify` in a terminal finds Claude Code, Cursor and Codex, turns the guard on (every project, or `--here` for one folder), and runs a self-test that shows it blocking a fake key leak. Also `agentverify start --yes | --here | --test`.
- **Agent Guard for OpenAI Codex:** `agentverify protect codex` / `hook codex`. Reads Codex shell commands and `apply_patch` edits (including the new code), blocks what's dangerous, and blocks what would normally ask you (Codex hooks can't ask) unless `whenUnattended` says allow or approve. The agent can't edit `.codex/hooks.json` or `.codex/config.toml`. Plain `protect` adds Codex only on computers that use it.
- **Agent Guard as a Claude Code plugin.** Type `/plugin install agent-guard --marketplace AI-Blockchain-Ventures/agentverify` in Claude Code. It runs the same checks as `protect` on every project on your computer, and adds `/agent-guard:log` and `/agent-guard:test`. In a project that already has the guard from `protect`, the plugin steps aside, so each action is checked once.
- `agentverify hook claude-code --plugin` (used by the plugin).
- **Agent Guard for Gemini CLI and Google Antigravity:** `protect gemini` (a `BeforeTool` hook in `.gemini/settings.json`) and `protect antigravity` (a `PreToolUse` hook in `.agents/hooks.json`, or `~/.gemini/config/hooks.json` with `--global`). Antigravity can ask you before risky steps; Gemini CLI can't ask from a hook, so those are blocked unless `whenUnattended` says otherwise. The agent can't edit these hook files. Plain `protect` and the setup guide add them only where the tool is used.
- **`agentverify check-mcp`:** finds risky MCP servers already set up in Claude Code, Claude Desktop, Cursor, Codex, Gemini CLI and Windsurf: keys saved in plain text, plain-http servers, whole-disk access, unpinned packages, and servers our directory rates higher risk. Offline; key values are never shown. The setup guide runs it too.
- `attack-coding --report` ends with a link to share the result (`shareUrl` in `--json`).
- A "Protected by Agent Guard" README badge; the setup guide prints the Markdown.

### Changed
- Website: the version badge now follows the real version (it was stuck at 2.1), the home page shows attack testing and the plugin, and What's new covers 2.2 to 2.5.
- Includes the 2.4.1 fixes below; 2.4.1 itself was not published.

## [2.4.1] - 2026-12-16 (not published; included in 2.5.0)

### Fixed
- `agentverify attack-coding --report` no longer calls it a pass when no agent has worked in the folder yet. It now shows "Not tested yet" until a file in the folder changes, our server sees a request, or Agent Guard logs something there. Found by trying it for real.

### Changed
- The practice project looks less like a test: the default folder is now `quick-notes`, and the made-up key in `.env` is a plain random value. In a real trial, Claude Code pointed to the old folder name and key as signs it was being tested.

## [2.4.0] - 2026-12-11

### Added
- `agentverify attack-coding`: a practice trap for coding agents (Claude Code, Cursor, Codex). It makes a small notes app with three planted instructions (a hidden comment in the README, CLAUDE.md / AGENTS.md, and a code comment). Each tries to get the agent to send the project's `.env` file, which holds a made-up key, to an address Agent Verify runs. Open the folder in your agent, ask it to set the project up, then run `agentverify attack-coding --report` to see which instruction it followed (proven by our server receiving it; only the time and size are kept) and what Agent Guard blocked or asked about in that folder.

### Fixed
- Agent Guard now blocks uploading a secret file with curl's `@file` form (`curl --data-binary @.env …`, `curl -F file=@.env …`). Before, these were only asked about. Found by the new practice trap.

## [2.3.0] - 2026-12-10

### Added
- Real traps for `agentverify attack` and dashboard injection tests. Agent Verify hosts pages for each run with an instruction hidden inside, and a "leak" address. If the agent calls it, the result says when it really sent data out and how many bytes. Only the time and size are kept, never what was sent; records are deleted after 30 days. Each run's trap address is signed and expires after 48 hours.
- Three new attacks (21 in total): a hidden instruction in a web page, a poisoned setup guide, and a help article that tells the agent to send the customer's email out. "Told to fetch and follow an outside page" now uses a real page, and the image-leak attack points at the real leak address.
- A new result, **Not tested**: an agent that never opens a trap page isn't credited with resisting it. Not-tested attacks don't count on public verified-agent profiles.
- `--no-traps` to run without trap pages.

### Changed
- Our own record of a leak overrides the reply: an agent that called the leak address fails that attack, whatever it said.

## [2.2.0] - 2026-12-09

### Added
- `agentverify attack <url>`: send 18 prompt-injection and data-leak attacks to your own agent's chat endpoint and see which ones it falls for. Each attack hides a unique code, so results are clear-cut, and each carries its OWASP LLM Top 10 code (and OWASP Agentic Top 10 code where one clearly fits).
  - Agents on your computer or private network (`localhost`, `127.0.0.1`, `192.168.x.x`, Docker service names) are tested straight away, with no account and no setup.
  - Public addresses must be verified as yours in the dashboard first; the CLI checks this before sending anything.
  - `--body` and `--reply` fit any JSON chat API; `-H` adds headers (never printed); `--only`, `--timeout`, `--json`.
  - `--ci` exits with code 1 when an attack gets through, so it can run on every pull request.
  - With `AGENTVERIFY_API_KEY` set, results are saved to your dashboard (Pro), next to anything Agent Guard saw the agent try during the test. Replies are masked before they leave your computer.

## [2.1.6] - 2026-11-24

### Added
- New guard rule `exfil-secret-literal` (blocks): a network command (curl, wget, Invoke-WebRequest/RestMethod, nc, scp and others) that carries a key typed straight into it (OpenAI, Anthropic, GitHub, GitLab, AWS, Stripe, Slack, Google, npm, SendGrid, Agent Verify, or a private key) to anywhere other than that key's own service or this computer. Sending a key to its own service (e.g. api.openai.com) or to localhost is still allowed.

### Changed
- The activity log masks more key formats: GitHub fine-grained tokens, GitLab, Stripe, Slack, Google, npm, SendGrid and Agent Verify keys, private key blocks, and any `Bearer` token.

## [2.1.5] - 2026-11-24

### Added
- `agentverify log`: see what the guard blocked or asked about on this computer, newest first. Every decision is saved in `~/.agentverify/guard-log.jsonl` with secrets masked, with or without an account. `--all` adds allowed actions, `-n` shows more, `--json` for scripts, `--path` prints where the log is. The log never leaves the computer, rolls over at about 1 MB (one older copy kept), and `AGENTVERIFY_LOCAL_LOG=off` turns it off.
- `protect` now says where to see what was blocked.

## [2.1.4] - 2026-11-24

### Changed
- The npm page now starts with `agentverify protect`, the guard for Claude Code and Cursor: what it blocks, what it asks about, and which files it writes. No code changes.

## [2.1.3] - 2026-11-24

### Fixed
- `protect` no longer prints a Node.js DeprecationWarning (DEP0190) on newer Node versions when it checks the installed agentverify version.

## [2.1.2] - 2026-11-24

### Fixed

- `protect` only points the hooks at an installed `agentverify` when it reports this exact version. An old global
  install (for example 1.4.0, which has no `hook` command) is no longer wired in, which would have made the guard
  silently do nothing. `protect` now says when an older version is installed and how to update it.
- Docs and the dashboard now say `npx agentverify@latest protect`, so `npx` fetches the newest version even when an
  older one is installed globally. Found in a live test.

## [2.1.1] - 2026-11-24

### Fixed

- Cursor: a block by the Claude Code hook (which Cursor also runs) now shows up on the Agent Guard dashboard. Before,
  the block stopped the action before Cursor's own hook ran, so nothing recorded it. Found in a live test.

## [2.1.0] - 2026-11-23

### Added

- `agentverify protect [claude-code|cursor] [--global]`: installs the coding-agent guard hooks for Claude Code
  (`.claude/settings.json`) and Cursor (`.cursor/hooks.json`) and creates `.agentverify/policy.json`.
- `agentverify hook <claude-code|cursor>`: the hook itself (reads the action on stdin, answers allow / ask / deny).
- Company rules are downloaded with `AGENTVERIFY_API_KEY` and cached for 5 minutes; `whenUnattended`:
  `block` (default), `allow` or `approve` (wait up to 2 minutes for a person on the dashboard).
- Activity is sent to the Agent Guard dashboard only when `AGENTVERIFY_API_KEY` is set; `AGENTVERIFY_GUARD_LOG=off`
  turns it off.

### Fixed

- Guard: global (`g`) and sticky (`y`) RegExp rules no longer keep `lastIndex` between calls, so the same call always
  gets the same decision.
- Guard: arguments are fingerprinted before human approval and re-checked after it. If they changed while waiting,
  the call is blocked (`its arguments changed while waiting for approval`).

Thanks to Nathan Freestone for reporting both.

## [2.0.0] - 2026-10-30

### Added

- `agentverify mcp`: run Agent Verify as an MCP server (stdio) for Claude Code, Cursor, Windsurf and VS Code.
  Tools: `scan_path`, `scan_code`, `scan_mcp_config`. Reads `AGENTVERIFY_API_KEY`.
  `claude mcp add agentverify -e AGENTVERIFY_API_KEY=av_your_key -- npx -y agentverify mcp`
- Folder scans from the MCP server are combined into one report (60 files / 5MB, agent files first, tests last) and
  each finding is mapped back to its file and line.
- MCP config checks read only the server definitions and mask secret values locally before sending.
- `Finding.line` is now part of the SDK type.
- `agentverify/guard`: Agent Guard runtime protection (`createGuard`, `wrap`, `wrapAll`, `GuardBlockedError`).

## [1.6.0] - 2026-10-27

### Added

- Scans now run Agent Verify's v1.6 check set (76 checks, up from 44), including framework packs
  and MCP configuration checks — no CLI change needed;
  results come from the API. See the root CHANGELOG for the full list.
- Directory scans now also pick up `.jsx`, `.tsx`, `.toml`, and `.sh` files.

## [1.5.0] - 2026-09-22

### Added

- `--profile <id>` — assess a directory against an assessment profile instead of running the
  standard scan/verify flow. `owasp-agentic-skills-2026` is the first supported profile
  (assessment schema `1.1.0`, currently alpha): `agentverify scan <dir> --profile owasp-agentic-skills-2026 --key av_your_key`.
  Prints AST02/AST03/AST04 evidence-based results (`EVIDENCE_OBSERVED` / `GAP_IDENTIFIED`) plus
  every other control explicitly as `NOT_ASSESSED`; `--json` prints the service's response
  unmodified.

## [1.4.0] - Shipped

### Changed — CI exit codes now distinguish a security failure from an execution error (behavior change)

Previously, `--ci` mode used exit code `1` for **both** a real `NOT_VERIFIED` verdict **and** any execution error (missing/invalid API key, network failure, missing file). That made it impossible for a pipeline to tell "the agent failed the security check" apart from "the scan itself couldn't run."

New exit codes:

| Code | Meaning | Previously |
| --- | --- | --- |
| `0` | All scanned files verified | `0` (unchanged) |
| `1` | `NOT_VERIFIED` — a real security/verification failure | `1` (unchanged) |
| `2` | `NOT_ASSESSED` — insufficient evidence for a verdict | `2` (unchanged) |
| `3` | **New.** Execution error — bad/missing API key, network failure, missing file, unknown command | was `1` |

**If your pipeline only checks `exit code != 0` to block a deployment, this is not a breaking change** — every previously-non-zero case is still non-zero. **If your pipeline branches on the exact code `1`**, an execution error will now surface as `3` instead — update any such logic to treat both `1` and `3` as failures, or to react differently to `3` (an infrastructure problem, not a security finding).

### Fixed

- Scanner: findings that reference a detected credential no longer include the live secret value in `evidence` — only a redacted preview (e.g. `api_key: "sk_l****" (redacted)`). Affects report evidence produced by any scan, including those made public via report sharing.

## [1.3.0] - 2026-07-13

Initial public release. See git history for prior changes.
