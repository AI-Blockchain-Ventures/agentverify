# Agent Verify

**Stop your AI coding agent from leaking your keys, deleting your files, or running a hidden instruction — before it happens.**

[![npm](https://img.shields.io/npm/v/agentverify.svg)](https://www.npmjs.com/package/agentverify)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

One command puts a guard between your AI coding agent — **Claude Code, Cursor, Codex, Gemini CLI, Antigravity, Continue, Roo** — and your computer. It checks every command, file read, file edit and MCP tool call *before* it runs, and blocks the dangerous ones. Free, and it runs on your machine.

```bash
npx agentverify
```

<p align="center">
  <img src="docs/assets/agent-verify-demo.gif" width="800" alt="Agent Verify scanning a GitHub repo: paste the link, press Scan agent, and get a report that says what to fix first">
</p>

## Why

AI coding agents are fast — and they'll happily `cat .env`, paste a secret into a commit, `rm -rf` the wrong folder, or follow an instruction hidden in a README or a web page. By the time you notice, it's already done. Agent Verify sits in front of the agent and stops the dangerous move while letting normal work through. Normal code scanners don't check what an agent is *connected to* or what it's *allowed to do* — this does.

## What the guard blocks — free, on your machine

**Blocked outright:**

- Reading `.env` files, SSH keys and cloud credentials
- Sending secrets out to the network
- Deleting whole folders (`rm -rf`)
- Force-pushing to `main`
- Piping a download straight into a shell

**Asks you first:** installing packages, deploying.
**Untouched:** running tests, editing code, the normal build loop.

It checks Bash, PowerShell and Windows `cmd`, catches wildcards and encoded commands, and inspects code the agent *writes* — so "write a script that reads .env, then run it" is caught too. Set the rules once for your whole team, and see every decision on a dashboard.

### New in 2.6

- **Answer your AI from your phone.** When an agent needs a person and nobody's at the screen, your phone buzzes — you see which AI is asking, what it wants to do, and the exact command. Tap Allow or Block. No app to install.
- **Stop all AIs.** One button blocks every connected agent at its next action until you let them work again.
- **Safe to ship?** `npx agentverify ship` checks the project your AI built for leaked keys and other risks and gives one plain answer — "Safe to ship", or the few things to fix first. Exits non-zero when it isn't, so you can gate a deploy on it.
- **Connect a computer — no key to copy.** Tell your AI to set it up; it shows one link, you press Connect, and that machine's guard reports to your dashboard.

### Two ways to install the guard

Any project, one command (finds Claude Code, Cursor and Codex, turns the guard on, and tests it):

```bash
npx agentverify
```

Or as a Claude Code plugin — type this in Claude Code:

```
/plugin install agent-guard --marketplace AI-Blockchain-Ventures/agentverify
```

## Try to break your own agents — free

- **`npx agentverify attack <url>`** — sends 21 prompt-injection and data-leak attacks to your chat agent, some hidden in real trap pages, and shows you proof when it falls for one.
- **`npx agentverify attack-coding`** — makes a practice project that tries to trick Claude Code, Cursor or Codex into leaking a fake key; `--report` gives you a link to share the result.
- **`npx agentverify check-mcp`** — audits the MCP servers already set up in Claude Code, Claude Desktop, Cursor, Codex, Gemini CLI and Windsurf for plaintext keys, plain-http servers, whole-disk access and self-updating packages. Runs on your computer; nothing is sent.

## Scan agent code before you ship it

**124 security checks** on your agent's code, prompts, tools and MCP config. Paste code, upload files, or point it at a GitHub repo, and get **VERIFIED** or **NOT VERIFIED** with the exact file and line for every problem.

- **In your browser** (your first scan needs no account): https://aimodularity.com/agentverify/
- **From your terminal:** `npx agentverify scan ./agents --key av_your_key`
- **Every pull request** on GitHub, GitLab and Bitbucket, plus a CLI and GitHub Action that can block risky merges.
- **Where you build:** a VS Code extension and an MCP server for Claude Code and Cursor.

## Pricing

| Plan | Price | What you get |
| --- | --- | --- |
| **Free** | $0 | The whole guard, all 124 checks, 10 scans/mo, GitHub PR bot (50/mo), VS Code + MCP, CLI + GitHub Action, private report history |
| **Pro** | $19.99/mo | Fix & re-check with corrected code, 100 scans/mo + 1,000 PR scans, prompt-injection tests, compliance evidence pack + PDF reports |
| **Team** | $25/seat/mo | Pro for every member, shared workspace, 300 scans per person |
| **Enterprise** | Contact us | [hello@aiblockchainventures.com](mailto:hello@aiblockchainventures.com) |

Pricing is defined once in [`apps/web/src/lib/pricing.ts`](apps/web/src/lib/pricing.ts) and mirrored in the Worker's quota table.

## ⭐ Star this repo

If the guard catches something scary — or saves you from leaking a key — **star the repo**. It's the fastest way to help other people who are shipping with AI coding agents find it.

---

## Under the hood

Agent Verify provides open-source CLI, CI, web and API tooling backed by a proprietary verification engine.

### Architecture

```
Dashboard ─┐
CLI ───────┼──► Worker API ──► server-side entitlement & scan quota ──► private scanner engine
API ───────┘         │
                      └──► D1 (billing/quota) · Firestore (reports, orgs, audit log)
```

Every scan — from the dashboard, the CLI, or a direct API call — goes through the same authenticated Worker route and the same server-owned monthly quota; there is no client-only or local-storage-based scan counter anywhere in the product, and no browser code ever runs the detection engine directly.

### What this repo contains — open source vs. proprietary

| Component | Location | License |
| --- | --- | --- |
| Web app (dashboard, reports, landing page) | `apps/web` | Open source (this repo, MIT) |
| CLI / SDK (`agentverify` on npm) | `packages/cli` | Open source (this repo, MIT) |
| Cloudflare Worker API | `workers/api` | Open source (this repo, MIT) |
| **Detection engine** (`@agentverify/scanner`) | `packages/scanner` | **Proprietary — not in this repository** |

### CLI reference

```bash
npm install -g agentverify
agentverify scan ./agents --key av_your_key
```

Get an API key from **Dashboard → API access** after signing in at https://aimodularity.com/agentverify/. Full docs, including the API contract, CI/CD integration and JSON output shape: https://aimodularity.com/agentverify/docs/

```bash
agentverify --help
agentverify --version
agentverify scan ./agents --key av_your_key            # scan a directory
agentverify scan --file agent.json --key av_your_key    # scan a single file
agentverify ship --key av_your_key                      # "Safe to ship?" check on a project
agentverify scan ./agents --key av_your_key --ci         # CI mode, strict exit codes
agentverify scan ./agents --key av_your_key --ci --policy standard  # + policy evaluation
```

CI exit codes distinguish a real security failure from an execution problem:

| Code | Meaning |
| --- | --- |
| `0` | All scanned files verified |
| `1` | `NOT_VERIFIED` — a real security/verification failure |
| `2` | `NOT_ASSESSED` — insufficient evidence for a verdict |
| `3` | Execution error — bad/missing API key, network failure, missing file (not a security finding) |

### GitHub Action

```yaml
- uses: AI-Blockchain-Ventures/agentverify@v2
  with:
    path: ./agents
    api-key: ${{ secrets.AGENTVERIFY_API_KEY }}
```

See [docs/github-action.md](./docs/github-action.md) for the full reference — Markdown/JSON output modes, PR comment posting, branch protection, and policy evaluation in CI.

### Web app

The dashboard (`apps/web`) provides scan history, report sharing, a check catalog, policy profiles, and organization/team management (roles: Owner/Admin/Member/Viewer) on top of the same Worker API the CLI uses — every dashboard scan is server-metered exactly like a CLI or API scan, never run or counted client-side.

### What Agent Verify analyzes

Permissions and tool access, MCP server connections and what they expose, execution/authorization controls, secrets and credential handling, runtime configuration, and dependencies — static analysis of submitted content, not a live sandbox execution.

### Verification output

- **VERIFIED** — sufficient execution context was assessed and the required trust controls passed.
- **NOT VERIFIED** — sufficient execution context was assessed and one or more security or protocol controls failed.
- **NOT ASSESSED** — the submitted content didn't contain enough agent execution context to make a decision. This is not a security failure, and it must never be read as VERIFIED.

Every finding is also labeled by how it was derived: **definite** (a concrete pattern was matched), **heuristic** (inferred from context — could be a false positive/negative), or **informational** (a neutral observation). Agent Verify does static analysis — it never executes submitted code — so it is honest about what it cannot see (see [Limitations](#limitations)).

### Artifact fingerprinting / signed attestations

Every scan computes a SHA-256 **artifact fingerprint** over the exact scanned content — identical content always produces the same fingerprint, independent of when it ran or whether the ruleset changed since. When server-side signing is configured, a scan result can carry a **signed attestation** (ECDSA P-256 / ES256) over the verdict, score and fingerprint — independently verifiable by any third party with nothing more than the published public key, with no shared secret and no need to trust Agent Verify's API at verification time.

### Policies

Built-in policy profiles (`standard`, `high-security`, `financial-agent`, `production-infrastructure`) can be evaluated against a scan's evidence in addition to — never instead of — the base verdict: a scan can be `VERIFIED` and still fail a stricter policy, but a policy can never turn a `NOT_VERIFIED` scan into a pass. Pass `--policy <id>` on the CLI or the `policy` input on the GitHub Action.

### Security model & proprietary scanner boundary

Billing, quota and authentication are server-authoritative — see [docs/billing-setup.md](./docs/billing-setup.md). Webhook payloads are signature-verified and processed idempotently, organization mutations are RBAC-enforced server-side (never trusting a client-supplied role), and Firestore Security Rules enforce per-user access control independently of the UI. Full detail and how to report an issue: [SECURITY.md](./SECURITY.md).

The detection engine — the rules that decide what's risky — is Agent Verify's core IP and is intentionally **not tracked in this git repository** (`packages/scanner/` is gitignored). The CLI and Worker call it over HTTPS or via a private build; nothing in this public repo bundles or exposes its source, and no browser-shipped code ever imports it. A permanent CI check (`npm run check:private-boundary`) builds the web app and statically inspects every emitted client bundle for proprietary markers on every change, so the boundary can't silently regress. Public CI validates the web app, CLI and Worker against a type-compatible stub of the scanner, so the public build is verifiable without the private engine ever being present.

### Documentation

- App docs: https://aimodularity.com/agentverify/docs/
- GitHub Action reference: [docs/github-action.md](./docs/github-action.md)
- Billing/entitlement architecture: [docs/billing-setup.md](./docs/billing-setup.md)
- Proprietary scanner boundary: [docs/private-scanner-boundary.md](./docs/private-scanner-boundary.md)
- Roadmap: [ROADMAP.md](./ROADMAP.md) · Changelog: [CHANGELOG.md](./CHANGELOG.md)

### Development

```bash
npm install
npm run dev               # apps/web dev server
npm run build             # apps/web production build
npm run build:cli         # packages/cli
npm run build:worker      # workers/api
npm run lint              # apps/web
npm run check:web         # apps/web typecheck
npm run check:worker      # workers/api typecheck
npm run test:worker       # workers/api tests
npm run test --workspace=packages/cli
npm run test:rules        # Firestore Security Rules against the real emulator
npm run check:private-boundary  # proprietary-boundary regression check
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full contributor guide.

### Limitations

Agent Verify performs **static** analysis of submitted content. It does not execute your agent and cannot see: runtime-only behavior, permissions/credentials granted dynamically at deploy time, remote policy enforced outside the codebase, production network ACLs, external identity provider policy, or runtime secrets injected outside the source. Every report includes a "What Agent Verify Could Not Determine" section stating this explicitly for that scan. Findings are evidence-based and heuristic, not a formal proof of security — a clean report is not a guarantee of safety, and a finding is not proof of exploitation.

## License

MIT — AI Blockchain Ventures LLC — hello@aiblockchainventures.com

MIT applies to the components in this repository (web app, CLI, Worker API) as listed above. The detection engine is proprietary, is not distributed under this license, and is not included in this repository.
