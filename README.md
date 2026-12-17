# Agent Verify

**Know what your AI agent can do before you deploy it.**

<p align="center">
  <img src="docs/assets/agent-verify-demo.gif" width="800" alt="Agent Verify scanning a GitHub repo: paste the link, press Scan agent, and get a 40/100 report that says what to fix first">
</p>

**The problem:** AI agents are given real tools: databases, email, payments, cloud accounts. One
leaked key, one tool with too much access, or one hidden instruction in a document can turn a
helpful agent into a data leak. Normal code scanners don't check what an agent is *connected to*
or what it's *allowed to do*.

**Agent Verify checks your agent before it ships and protects it while it runs:**

- **124 security checks** on your agent's code, prompts, tools and MCP config. Paste code, upload
  files or point it at a GitHub repo, and get **VERIFIED** or **NOT VERIFIED** with the exact file
  and line for every problem.
- **Fix & re-check:** a plain-English fix and corrected code for each finding, then re-check in
  seconds (Pro).
- **Every pull request checked** on GitHub, GitLab and Bitbucket, plus a CLI and GitHub Action
  that can block risky merges.
- **Attack-test your own agents, free:** `npx agentverify attack <url>` sends 21 prompt-injection
  and data-leak attacks to your chat agent, some hidden in real trap pages, and shows proof when it
  falls for one. `npx agentverify attack-coding` makes a practice project that tries to trick
  Claude Code, Cursor or Codex into leaking a fake key, and `--report` gives you a link to share
  the result.
- **Check your MCP servers, free:** `npx agentverify check-mcp` looks at the MCP servers already set
  up in Claude Code, Claude Desktop, Cursor, Codex, Gemini CLI and Windsurf and flags keys saved in
  plain text, plain-http servers, whole-disk access and packages that update themselves. It runs on
  your computer only. The setup guide (`npx agentverify`) does this too.
- **Guard for AI coding agents (Claude Code, Cursor, Codex, Gemini CLI and Antigravity), free:** one command in your project
  checks every command, file read, file edit and MCP tool call before it runs. Reading `.env`
  and SSH keys, sending secrets out, wiping folders and force-pushing to main are blocked;
  installing packages and deploying ask you first; normal work like running tests is untouched.
  Set company rules once for every developer, approve risky steps from your phone, and see every
  decision on a dashboard.
- **Agent Guard** at runtime for your own agents: allow lists, a person's approval for risky
  tools, and every decision on a dashboard.
- **Works where you build:** a VS Code extension and an MCP server for Claude Code and Cursor.

**Protect your computer from your AI coding agent** (finds Claude Code, Cursor and Codex, turns the guard on, and tests it):

```bash
npx agentverify
```

**Or install Agent Guard as a Claude Code plugin** (type this in Claude Code):

```
/plugin install agent-guard --marketplace AI-Blockchain-Ventures/agentverify
```

**Scan an agent:** [free in your browser](https://aimodularity.com/agentverify/) (your first scan
needs no account), or from your terminal:

```bash
npx agentverify scan ./agents --key av_your_key
```

Agent Verify provides open-source CLI, CI, web integration, and API tooling backed by a
proprietary verification engine — see [Privacy & proprietary scanner boundary](#privacy--proprietary-scanner-boundary).

## Architecture

```
Dashboard ─┐
CLI ───────┼──► Worker API ──► server-side entitlement & scan quota ──► private scanner engine
API ───────┘         │
                      └──► D1 (billing/quota) · Firestore (reports, orgs, audit log)
```

Every scan — from the dashboard, the CLI, or a direct API call — goes through the same
authenticated Worker route and the same server-owned monthly quota; there is no client-only or
local-storage-based scan counter anywhere in the product, and no browser code ever runs the
detection engine directly. See [Web App](#web-app) and [Privacy & proprietary scanner
boundary](#privacy--proprietary-scanner-boundary) for how that boundary is enforced and verified.

## What this repo contains — open source vs. proprietary

| Component | Location | License |
| --- | --- | --- |
| Web app (dashboard, reports, landing page) | `apps/web` | Open source (this repo, MIT) |
| CLI / SDK (`agentverify` on npm) | `packages/cli` | Open source (this repo, MIT) |
| Cloudflare Worker API | `workers/api` | Open source (this repo, MIT) |
| **Detection engine** (`@agentverify/scanner`) | `packages/scanner` | **Proprietary — not in this repository** |

## Quick Start — CLI

```bash
npm install -g agentverify
agentverify scan ./agents --key av_your_key
```

Get an API key from **Dashboard → API access** after signing in at
https://aimodularity.com/agentverify/. Full docs, including the API contract, CI/CD integration,
and JSON output shape: https://aimodularity.com/agentverify/docs/

```bash
agentverify --help
agentverify --version
agentverify scan ./agents --key av_your_key           # scan a directory
agentverify scan --file agent.json --key av_your_key   # scan a single file
agentverify scan ./agents --key av_your_key --ci        # CI mode, strict exit codes
agentverify scan ./agents --key av_your_key --ci --policy standard  # + policy evaluation
```

CI exit codes distinguish a real security failure from an execution problem:

| Code | Meaning |
| --- | --- |
| `0` | All scanned files verified |
| `1` | `NOT_VERIFIED` — a real security/verification failure |
| `2` | `NOT_ASSESSED` — insufficient evidence for a verdict |
| `3` | Execution error — bad/missing API key, network failure, missing file (not a security finding) |

## GitHub Action

```yaml
- uses: AI-Blockchain-Ventures/agentverify@v2
  with:
    path: ./agents
    api-key: ${{ secrets.AGENTVERIFY_API_KEY }}
```

See [docs/github-action.md](./docs/github-action.md) for the full reference — Markdown/JSON
output modes, PR comment posting, branch protection, and policy evaluation in CI.

## Web App

The dashboard (`apps/web`) provides scan history, report sharing, a check catalog, policy
profiles, and organization/team management (roles: Owner/Admin/Member/Viewer) on top of the same
Worker API the CLI uses — every dashboard scan is server-metered exactly like a CLI or API scan,
never run or counted client-side.

## What Agent Verify analyzes

Permissions and tool access, MCP server connections and what they expose, execution/authorization
controls, secrets and credential handling, runtime configuration, and dependencies — static
analysis of submitted content, not a live sandbox execution.

## Verification output

- **VERIFIED** — sufficient execution context was assessed and the required trust controls passed.
- **NOT VERIFIED** — sufficient execution context was assessed and one or more security or protocol controls failed.
- **NOT ASSESSED** — the submitted content didn't contain enough agent execution context to make a decision. This is not a security failure, and it must never be read as VERIFIED.

Every finding is also labeled by how it was derived: **definite** (a concrete pattern was
matched), **heuristic** (inferred from context — could be a false positive/negative), or
**informational** (a neutral observation). Agent Verify does static analysis — it never executes
submitted code — so it is honest about what it cannot see: see [Limitations](#limitations) below.

## Artifact fingerprinting / signed attestations

Every scan computes a SHA-256 **artifact fingerprint** over the exact scanned content — identical
content always produces the same fingerprint, independent of when it ran or whether the ruleset
changed since. When server-side signing is configured, a scan result can carry a **signed
attestation** (ECDSA P-256 / ES256) over the verdict, score, and fingerprint — independently
verifiable by any third party with nothing more than the published public key, with no shared
secret and no need to trust Agent Verify's API at verification time.

## Policies

Built-in policy profiles (`standard`, `high-security`, `financial-agent`,
`production-infrastructure`) can be evaluated against a scan's evidence in addition to — never
instead of — the base verdict: a scan can be `VERIFIED` and still fail a stricter policy, but a
policy can never turn a `NOT_VERIFIED` scan into a pass. Pass `--policy <id>` on the CLI or the
`policy` input on the GitHub Action.

## Security model

Billing, quota, and authentication are server-authoritative — see
[docs/billing-setup.md](./docs/billing-setup.md) for the full architecture. Webhook payloads are
signature-verified and processed idempotently, organization mutations are RBAC-enforced
server-side (never trusting a client-supplied role), and Firestore Security Rules enforce
per-user access control independently of the UI. Full detail and how to report an issue:
[SECURITY.md](./SECURITY.md).

## Privacy & proprietary scanner boundary

The detection engine — the actual rules that decide what's risky — is Agent Verify's core IP and
is intentionally **not tracked in this git repository** (`packages/scanner/` is gitignored). The
CLI and Worker call it over HTTPS or via a private build; nothing in this public repo bundles or
exposes its source, and no browser-shipped code ever imports it — only Worker-side (server-only)
code does. A permanent CI check (`npm run check:private-boundary`) builds the web app and
statically inspects every emitted client bundle for known proprietary markers on every change, so
this boundary can't silently regress. Public CI validates the web app, CLI, and Worker against a
type-compatible stub of the scanner (see `scripts/create-ci-scanner-stub.mjs`) so the public build
is verifiable without the private engine ever being present.

## Plans

Free (10 scans/month, all 124 checks, PR checks, private report history), Pro ($19.99/month —
full remediation guidance, corrected snippets, A2SPA implementation guidance, prompt-injection
tests, PDF export, 100 scans/month), Team ($25 per seat per month — Pro for every member, 300
scans per person, shared workspace), Enterprise (contact us). Pricing is defined once in
`apps/web/src/lib/pricing.ts` and mirrored in the Worker's quota table
(`workers/api/src/billing.ts`) — see those files for the current source of truth.

## Documentation

- App docs: https://aimodularity.com/agentverify/docs/
- GitHub Action reference: [docs/github-action.md](./docs/github-action.md)
- Billing/entitlement architecture: [docs/billing-setup.md](./docs/billing-setup.md)
- Proprietary scanner boundary: [docs/private-scanner-boundary.md](./docs/private-scanner-boundary.md)
- Roadmap: [ROADMAP.md](./ROADMAP.md)
- Changelog: [CHANGELOG.md](./CHANGELOG.md)

## Development

```bash
npm install
npm run dev              # apps/web dev server
npm run build             # apps/web production build
npm run build:cli         # packages/cli
npm run build:worker      # workers/api
npm run lint               # apps/web
npm run check:web          # apps/web typecheck
npm run check:worker       # workers/api typecheck
npm run test:worker        # workers/api tests
npm run test --workspace=packages/cli
npm run test:rules         # Firestore Security Rules against the real emulator
npm run check:private-boundary  # proprietary-boundary regression check
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full contributor guide, including what you can
and cannot modify and PR expectations.

## Limitations

Agent Verify performs **static** analysis of submitted content. It does not execute your agent
and cannot see: runtime-only behavior, permissions/credentials granted dynamically at deploy
time, remote policy enforced outside the codebase, production network ACLs, external identity
provider policy, or runtime secrets injected outside the source. Every report includes a "What
Agent Verify Could Not Determine" section stating this explicitly for that scan. Findings are
evidence-based and heuristic, not a formal proof of security — a clean report is not a guarantee
of safety, and a finding is not proof of exploitation.

## License

MIT — AI Blockchain Ventures LLC — hello@aiblockchainventures.com

MIT applies to the components in this repository (web app, CLI, Worker API) as listed above. The
detection engine is proprietary, is not distributed under this license, and is not included in
this repository.
