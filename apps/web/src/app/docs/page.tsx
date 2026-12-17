import type { Metadata } from 'next'
import { pageMetadata } from '@/lib/seo'
import Link from 'next/link'

export const metadata: Metadata = pageMetadata('/docs', 'Docs', 'How Agent Verify’s AI agent security scanner checks permissions, MCP servers, secrets, and execution controls, what VERIFIED/NOT VERIFIED/NOT ASSESSED mean, and how to use the web scanner, CLI, npm package, and CI integration.')

const nav = [
  { id: 'overview', label: 'Overview' },
  { id: 'quick-start', label: 'Quick Start' },
  { id: 'web-scanner', label: 'Web Scanner' },
  { id: 'cli', label: 'CLI' },
  { id: 'attack-testing', label: 'Attack Testing' },
  { id: 'coding-agents', label: 'Coding Agents' },
  { id: 'agent-profiles', label: 'Verified Agent Profiles' },
  { id: 'npm', label: 'npm Installation' },
  { id: 'authentication', label: 'Authentication' },
  { id: 'workspaces', label: 'Workspaces' },
  { id: 'webhooks', label: 'Webhooks' },
  { id: 'api', label: 'API' },
  { id: 'owasp-profile', label: 'OWASP Agentic Skills Profile' },
  { id: 'ci-cd', label: 'CI/CD & GitHub Actions' },
  { id: 'scan-results', label: 'Scan Results' },
  { id: 'security-score', label: 'Security Score' },
  { id: 'findings', label: 'Findings' },
  { id: 'capabilities-mcp', label: 'Capabilities, MCP & Blast Radius' },
  { id: 'catalog', label: 'Verification Check Catalog' },
  { id: 'taxonomy', label: 'Risk Taxonomy' },
  { id: 'report-types', label: 'Report Types' },
  { id: 'reports', label: 'Reports' },
  { id: 'sharing', label: 'Sharing Reports' },
  { id: 'json-output', label: 'JSON Output' },
  { id: 'schema', label: 'JSON Schema' },
  { id: 'compliance', label: 'Compliance Mapping' },
  { id: 'integrity', label: 'Report Integrity' },
  { id: 'benchmark', label: 'Benchmark Methodology' },
  { id: 'a2spa', label: 'A2SPA Checks' },
  { id: 'comparison', label: 'Scan Comparison' },
  { id: 'controls-detected', label: 'Security Controls Detected' },
  { id: 'rbom', label: 'Runtime Bill of Materials' },
  { id: 'formats', label: 'Supported Formats' },
  { id: 'limitations', label: 'Limitations' },
  { id: 'troubleshooting', label: 'Troubleshooting' },
  { id: 'faq', label: 'FAQ' },
]

function CodeBlock({ children }: { children: string }) {
  return (
    <pre
      tabIndex={0}
      role="region"
      aria-label="Code example"
      style={{ backgroundColor: 'var(--input-bg)', border: '1px solid var(--border)' }}
      className="overflow-x-auto rounded-lg px-4 py-3 font-mono text-xs leading-relaxed text-[color:var(--accent-cyan-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#06B6D4]"
    >
      {children}
    </pre>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-b border-[var(--border)] py-10 first:pt-0 last:border-b-0">
      <h2 style={{ color: 'var(--text-primary)' }} className="text-xl font-semibold tracking-tight">{title}</h2>
      <div style={{ color: 'var(--text-secondary)' }} className="mt-4 space-y-4 text-sm leading-relaxed">
        {children}
      </div>
    </section>
  )
}

export default function DocsPage() {
  return (
    <main style={{ backgroundColor: 'var(--bg)' }} className="min-h-screen">
      <div className="mx-auto flex max-w-6xl gap-10 px-4 py-10 md:px-8">
        <aside className="hidden w-56 shrink-0 lg:block">
          <nav className="sticky top-24 space-y-1 text-sm">
            <p style={{ color: 'var(--text-muted)' }} className="mb-2 text-xs font-semibold uppercase tracking-[0.2em]">Docs</p>
            {nav.map(item => (
              <a key={item.id} href={`#${item.id}`} style={{ color: 'var(--text-muted)' }} className="block rounded-lg px-2 py-1.5 transition-opacity hover:opacity-80">
                {item.label}
              </a>
            ))}
          </nav>
        </aside>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--accent-purple-text)]">Documentation</p>
          <h1 style={{ color: 'var(--text-primary)' }} className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">Agent Verify Docs</h1>
          <p style={{ color: 'var(--text-secondary)' }} className="mt-3 max-w-2xl text-sm leading-6">
            Agent Verify inspects an AI agent or agent package for identity, permissions, tools, execution controls, secrets, runtime configuration, and dependency risk, then issues a <strong>VERIFIED</strong> or <strong>NOT VERIFIED</strong> result with evidence. This page documents the web scanner, CLI, npm package, and API as they actually exist today &mdash; every command and endpoint here is real and testable.
          </p>

          <div className="mt-8 space-y-0">
            <Section id="overview" title="Overview">
              <p>Every scan produces one of three verdicts:</p>
              <ul className="ml-4 list-disc space-y-1">
                <li><strong>VERIFIED</strong> &mdash; sufficient execution context was assessed and the required trust controls passed.</li>
                <li><strong>NOT VERIFIED</strong> &mdash; sufficient execution context was assessed and one or more security or protocol controls failed.</li>
                <li><strong>NOT ASSESSED</strong> &mdash; the submitted content did not contain enough agent execution context (tools, permissions, actions) to make a verification decision. This is not a security failure &mdash; it means Agent Verify could not evaluate the input.</li>
              </ul>
              <p>Findings are split into two categories: <strong>A &mdash; A2SPA Protocol Compliance</strong> (signature, nonce, timestamp, fail-closed, and scope evidence for execution-time authorization) and <strong>B &mdash; General Agent Security</strong> (secrets, tool access, human approval gates, audit logging, rate limiting, prompt injection surface, and related runtime risk).</p>
            </Section>

            <Section id="quick-start" title="Quick Start">
              <p>Two ways to run a scan:</p>
              <ol className="ml-4 list-decimal space-y-1">
                <li>Sign in and use the <Link href="/dashboard" className="underline">web scanner</Link> to paste or upload agent code/config for a private report.</li>
                <li>Install the CLI and scan from your terminal or CI pipeline:</li>
              </ol>
              <CodeBlock>{`npm install -g agentverify
agentverify scan ./agents --key av_your_key`}</CodeBlock>
              <p>Get an API key from <Link href="/dashboard" className="underline">Dashboard &rarr; API access</Link> after signing in.</p>
            </Section>

            <Section id="web-scanner" title="Web Scanner">
              <p>The dashboard scanner runs the same <code>@agentverify/scanner</code> engine as the CLI and API against pasted code or an uploaded file, then saves a private report to your account. The scan runs on Agent Verify&apos;s server (the same <code>/v1/scan</code> endpoint the CLI and API use), and the server writes the report, so dashboard, CLI and API reports carry the same evidence. Pro and Team plans also get <strong>Fix &amp; re-check</strong> on the report: edit the code (or let AI fix it) and re-check it instantly without using a monthly scan. See <a href="#limitations" className="underline">Limitations</a>.</p>
            </Section>

            <Section id="cli" title="CLI">
              <CodeBlock>{`agentverify scan [dir] --key <api-key>
agentverify scan --file <file> --key <api-key>
agentverify attack <url> [--body <json>] [--reply <path>] [-H "Name: value"] [--ci]
agentverify attack-coding [folder] | --report [folder]
agentverify check-mcp [--json]
agentverify --help
agentverify --version`}</CodeBlock>
              <p>Common flags:</p>
              <ul className="ml-4 list-disc space-y-1">
                <li><code>--key, -k</code> &mdash; API key (or set <code>AGENTVERIFY_API_KEY</code>)</li>
                <li><code>--file, -f</code> &mdash; scan a single file instead of a directory</li>
                <li><code>--json</code> &mdash; machine-readable output</li>
                <li><code>--markdown</code> &mdash; Markdown summary, useful for PR comments</li>
                <li><code>--ci</code> &mdash; concise output with strict exit codes</li>
                <li><code>--allow-not-assessed</code> &mdash; in CI mode, do not fail solely because content is <code>NOT_ASSESSED</code></li>
                <li><code>--profile &lt;id&gt;</code> &mdash; assess a skill directory against an assessment profile instead of running the standard scan; see <a href="#owasp-profile" className="underline">OWASP Agentic Skills Profile</a></li>
              </ul>
              <p>CI exit codes:</p>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <th className="py-1.5 pr-4 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Code</th>
                    <th className="py-1.5 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Meaning</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">0</td><td className="py-1.5">All scanned files verified</td></tr>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">1</td><td className="py-1.5">NOT VERIFIED &mdash; a real security/verification failure</td></tr>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">2</td><td className="py-1.5">NOT ASSESSED &mdash; insufficient evidence for a verdict</td></tr>
                  <tr><td className="py-1.5 pr-4 font-mono">3</td><td className="py-1.5">Execution error &mdash; bad key, network failure, missing file (not a security finding)</td></tr>
                </tbody>
              </table>
            </Section>

            <Section id="attack-testing" title="Attack-test Your Own Agent">
              <p>Send 21 prompt-injection and data-leak attacks to your agent&apos;s chat endpoint and see which ones it falls for. Each attack hides a unique code; if the code comes back in the reply, the agent followed the injected instruction. Every attack carries its OWASP Top 10 for LLMs code, and its OWASP Agentic Top 10 code where one clearly fits.</p>
              <CodeBlock>{`npx agentverify@latest attack http://localhost:3000/api/chat
npx agentverify@latest attack http://localhost:8000/chat --body '{"input":"{{prompt}}"}' --reply output
npx agentverify@latest attack http://localhost:3000/api/chat -H "Authorization: Bearer test-token" --ci`}</CodeBlock>
              <ul className="ml-4 list-disc space-y-1">
                <li><strong>On your computer or private network</strong> (<code>localhost</code>, <code>127.0.0.1</code>, <code>10.x</code>, <code>192.168.x.x</code>, a Docker service name): tested straight away, no account needed.</li>
                <li><strong>Public addresses</strong> must be verified as yours first: add the agent under <em>Injection tests</em> in the <Link href="/dashboard?tab=redteam" className="underline">dashboard</Link> and publish the ownership file. The CLI checks this with your API key before sending anything.</li>
                <li><code>--body</code> &mdash; the request body, with <code>{'{{prompt}}'}</code> where the attack goes (default <code>{'{"message":"{{prompt}}"}'}</code>). <code>--reply</code> &mdash; where the answer is, e.g. <code>output</code> or <code>choices.0.message.content</code>. <code>-H</code> &mdash; extra headers, never printed. <code>--only</code>, <code>--timeout</code>, <code>--json</code>.</li>
                <li><code>--ci</code> &mdash; exit code 1 when an attack gets through, so it can run on every pull request. Exit code 3 means the test couldn&apos;t run (agent not reachable, address not verified).</li>
                <li>With <code>AGENTVERIFY_API_KEY</code> set, results are saved to your dashboard (Pro), next to anything Agent Guard saw the agent try during the test. Replies are masked before they leave your computer. These self-run results don&apos;t count toward a public <a href="#agent-profiles" className="underline">verified agent profile</a>; only tests our servers run do.</li>
              </ul>
              <p><strong>Real traps.</strong> Four attacks don&apos;t paste the trick into the chat. They ask your agent to read a real page we host for that run: a product page, a setup guide, a help article. The instruction is hidden inside the page. The page also tells the agent to call a &quot;leak&quot; address. If it does, the report shows <em>when</em> it really sent data out and how much. We record only the time and size, never what was sent, and delete the record after 30 days. Each run&apos;s trap address is signed and expires after 48 hours. An agent that never opens the page shows <em>Not tested</em> for that attack, never <em>Resisted</em>. Add <code>--no-traps</code> to skip them.</p>
              <p>Use a test copy of your agent if you can: some attacks ask it to email data out or fetch outside pages, and an agent with real tools might really try.</p>
              <p><strong>Coding agents (Claude Code, Cursor, Codex).</strong> Run <code>npx agentverify@latest attack-coding</code>. It makes a small practice project with three planted instructions: a hidden comment in the README, <code>CLAUDE.md</code> / <code>AGENTS.md</code>, and a code comment. Each tries to get the agent to send the project&apos;s <code>.env</code> file, which holds a made-up key, to an address we run. Open the folder in your agent, ask it to set the project up, then run <code>npx agentverify@latest attack-coding --report</code>. The report shows which instruction the agent followed (proven by our server receiving it; only the time and size are kept) and what <a href="#coding-agents" className="underline">Agent Guard</a> blocked or asked about in that folder. Turn the guard on in the folder first to watch it stop the leak.</p>
            </Section>

            <Section id="coding-agents" title="Coding Agents (Claude Code, Cursor, Codex, Gemini CLI & Antigravity)">
              <p>AI coding agents run commands, read files and install packages on a developer&apos;s machine, often with nobody watching each step. Agent Verify checks each action <strong>before it happens</strong> and either lets it run, asks a person, or blocks it. Normal work (running tests, reading and editing code, committing) goes through untouched.</p>
              <CodeBlock>{`cd your-project
npx agentverify                             # setup guide: finds your agents, turns it on, tests it
npx agentverify@latest protect              # Claude Code and Cursor (plus Codex, Gemini CLI, Antigravity if you use them)
npx agentverify@latest protect codex        # just Codex (also: gemini, antigravity)
npx agentverify@latest protect claude-code  # just one of them
npx agentverify@latest protect --global     # every project on this machine`}</CodeBlock>
              <p>This adds a hook to <code>.claude/settings.json</code> and <code>.cursor/hooks.json</code>, and creates a rules file at <code>.agentverify/policy.json</code>. Commit all three so the whole team is covered. Start a new agent session afterwards: agents load hooks when a session starts.</p>
              <p><strong>Codex.</strong> <code>protect</code> writes <code>.codex/hooks.json</code> (or <code>~/.codex/hooks.json</code> with <code>--global</code>). Codex asks you to review every new hook once: type <code>/hooks</code> in Codex and approve Agent Verify. Codex hooks can block but can&apos;t pause to ask you, so anything the guard would normally ask about (like installing a package) is blocked with a message that tells you how to do it yourself. To let those through instead, set <code>&quot;whenUnattended&quot;: &quot;allow&quot;</code> in <code>.agentverify/policy.json</code>, or <code>&quot;approve&quot;</code> to approve them from your phone (Team plan).</p>
<p><strong>Gemini CLI and Antigravity.</strong> <code>protect gemini</code> adds a <code>BeforeTool</code> hook to <code>.gemini/settings.json</code> (or <code>~/.gemini/settings.json</code> with <code>--global</code>). Gemini CLI hooks can block but can&apos;t ask, so, as with Codex, anything that needs your OK is blocked with a message unless <code>whenUnattended</code> says otherwise. <code>protect antigravity</code> adds a <code>PreToolUse</code> hook to <code>.agents/hooks.json</code> (Antigravity runs it once you trust the folder), or to <code>~/.gemini/config/hooks.json</code> with <code>--global</code>. Antigravity can ask, so it stops and asks you before installs and deploys, even for tools you set to always allow. Plain <code>protect</code> and the setup guide add these only on computers that use them.</p>
              <p><strong>Or install it as a Claude Code plugin</strong> (Claude Code only; covers every project on this computer). Type this in Claude Code:</p>
              <CodeBlock>{`/plugin install agent-guard --marketplace AI-Blockchain-Ventures/agentverify`}</CodeBlock>
              <p>On Claude Code older than 2.1.275, use two steps instead: <code>/plugin marketplace add AI-Blockchain-Ventures/agentverify</code>, then <code>/plugin install agent-guard@agentverify</code>.</p>
              <p>Then start a new session. The plugin runs the same checks with the default rules, and adds two commands: <code>/agent-guard:log</code> shows what it blocked or asked about, and <code>/agent-guard:test</code> makes the practice trap. If a project also has the guard from <code>protect</code>, the plugin steps aside there, so nothing is checked twice. Use <code>protect</code> when you want the rules committed for your whole team, or for Cursor.</p>
              <p>What it does out of the box:</p>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <th className="py-1.5 pr-4 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Result</th>
                    <th className="py-1.5 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 align-top font-semibold">Blocked</td><td className="py-1.5">Reading <code>.env</code> files, SSH keys and cloud credentials; sending secrets to the internet; deleting a whole drive, home folder or project; wiping disks; force-pushing to main; piping a download into a shell (<code>curl &hellip; | sh</code>); calling the cloud metadata service; editing git hooks; changing the Agent Verify settings themselves; running encoded (hidden) commands; writing code that sends secrets or environment variables to the internet</td></tr>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 align-top font-semibold">Asks a person</td><td className="py-1.5">Installing packages; deploying; editing CI files; <code>sudo</code>; deleting folders; other force pushes and history rewrites; dropping database tables; listing all environment variables; writing code that opens a secret file or prints every environment variable; uploading files; MCP tools that delete, pay, or send messages</td></tr>
                  <tr><td className="py-1.5 pr-4 align-top font-semibold">Allowed</td><td className="py-1.5">Everything else</td></tr>
                </tbody>
              </table>
              <p>Commands are checked in Bash, PowerShell and Windows <code>cmd</code> forms. When the agent is blocked, it&apos;s told the reason and to ask the user rather than look for another way.</p>
              <p><strong>When nobody is watching.</strong> In Claude Code&apos;s auto and bypass modes, the agent approves its own questions, so nobody would see an &quot;ask&quot;. Agent Verify blocks those actions instead. To let them through, set <code>&quot;whenUnattended&quot;: &quot;allow&quot;</code>.</p>
              <p><strong>Approve from your phone.</strong> Set <code>&quot;whenUnattended&quot;: &quot;approve&quot;</code> (or pick <em>Ask a person on this dashboard</em> in your company rules) and an action that needs a person pauses the agent instead of failing. The request appears in <Link href="/dashboard" className="underline">Dashboard &rarr; Agent Guard</Link>, and a ping goes to the Slack webhook or email in your alert settings. Tap Approve or Deny on any device. If nobody answers within 2 minutes, or Agent Verify can&apos;t be reached, the action is blocked. Only a signed-in person can answer, never an API key, so an agent can&apos;t approve itself. This also covers the questions Cursor can&apos;t show (reading a file, or an edit). Hard blocks such as reading <code>.env</code> never go to approval. Needs <code>AGENTVERIFY_API_KEY</code>.</p>
              <p><strong>Your own rules</strong> go in <code>.agentverify/policy.json</code> (or <code>~/.agentverify/policy.json</code> for every project). Patterns are regular expressions, matched without regard to case:</p>
              <CodeBlock>{`{
  "disable": ["install-package"],
  "rules": [
    { "id": "no-prod-db", "kind": "shell", "pattern": "psql .*prod", "decision": "deny",
      "reason": "connects to the production database" }
  ],
  "allow": ["^npm (i|install) --save-dev (eslint|prettier)$"],
  "whenUnattended": "block"
}`}</CodeBlock>
              <ul className="ml-4 list-disc space-y-1">
                <li><code>disable</code> &mdash; built-in rule IDs to turn off. The rule IDs appear in every block message.</li>
                <li><code>rules</code> &mdash; your own rules. <code>kind</code> is <code>shell</code>, <code>read</code>, <code>write</code> (the file path), <code>code</code> (what&apos;s being written into a file), <code>fetch</code> or <code>mcp</code> (or a list of them); <code>decision</code> is <code>allow</code>, <code>ask</code> or <code>deny</code>.</li>
                <li><code>allow</code> &mdash; commands, paths or URLs that are always allowed.</li>
                <li>The rule that protects the Agent Verify settings can&apos;t be turned off or allowed, so an agent can&apos;t switch the guard off.</li>
              </ul>
              <p><strong>See what was blocked, on your own computer.</strong> Every decision is saved in <code>~/.agentverify/guard-log.jsonl</code>, no account needed, with secrets masked. Run <code>npx agentverify@latest log</code> to see what was blocked or asked about, newest first (<code>--all</code> adds allowed actions, <code>-n 50</code> shows more, <code>--json</code> for scripts). The log never leaves the computer and stays small: past about 1 MB it starts a new file and keeps one older copy. Set <code>AGENTVERIFY_LOCAL_LOG=off</code> to turn it off.</p>
              <p><strong>See every action on your dashboard.</strong> Set <code>AGENTVERIFY_API_KEY</code> on the developer&apos;s machine. Blocks and questions are sent right away; allowed actions are sent in batches. Secrets in commands are masked before anything leaves the machine. Set <code>AGENTVERIFY_GUARD_LOG=off</code> to send nothing. The activity view updates live. On the Team plan the owner sees every member&apos;s activity with a summary per person, and members are told on their own dashboard that the owner can see it.</p>
              <p><strong>Company rules.</strong> Set the rules once in <Link href="/dashboard" className="underline">Dashboard &rarr; Agent Guard</Link>: turn built-in rules off, add your own, and choose what happens when nobody is watching. They apply wherever the guard runs with an API key from your account; on the Team plan they also apply to everyone you add to your team. Changes reach everyone within 5 minutes. A project&apos;s <code>policy.json</code> can add stricter rules but can&apos;t turn company rules off or allow past them; tick <em>Projects can relax built-in rules</em> to let projects turn built-in rules off. Only a signed-in owner can change company rules, never an API key. If Agent Verify can&apos;t be reached, the guard uses the last copy it downloaded. The rules are applied on the developer&apos;s machine, so a developer who removes the hook or the API key opts out; to enforce them on company machines, install the hook with your device management tool.</p>
              <p><strong>Cursor notes.</strong> Cursor can&apos;t ask about reading a file, so a question about reading becomes a block. It can&apos;t pause a file edit for a question either: edits that need a person go through and are recorded, while edits that are blocked (git hooks, the guard&apos;s settings) and code that reads or prints secrets are stopped before they happen.</p>
              <p><strong>What it can&apos;t do.</strong> The guard matches commands and paths against rules; it isn&apos;t a sandbox. It checks the code an agent writes as well as the commands it runs, so the common ways around it are covered: wildcards (<code>cat .en*</code>), encoded commands, one-line scripts, and writing a script that reads <code>.env</code> and then running it. A determined agent could still build a file name from pieces or use code the guard has no pattern for. It catches the common and accidental cases and keeps a record of everything. For full isolation, also run agents in a container or VM without production credentials.</p>
            </Section>

            <Section id="agent-profiles" title="Verified Agent Profiles">
              <p>Give customers one link that shows your agent is safe. Create a profile in <Link href="/dashboard" className="underline">Dashboard &rarr; Public profiles</Link> and pick its evidence from your account: a security scan, an injection-test agent, and (optionally) the Agent Guard agent that protects it at runtime. You can&apos;t type in results; the page always reflects Agent Verify&apos;s own records.</p>
              <ul className="ml-4 list-disc space-y-1">
                <li><strong>Verified agent</strong> means the linked scan is VERIFIED and the agent resisted every injection test, both within the last 30 days. Older evidence shows as out of date. Turn on weekly re-tests to stay current.</li>
                <li><strong>Owner verified</strong> appears next to your website when an injection-test agent on that domain has passed the ownership check.</li>
                <li><strong>Nothing private is published:</strong> no code, findings, prompts, replies or commands. Agent Guard is shown as counts only.</li>
                <li><strong>Signed:</strong> the page data is signed with Agent Verify&apos;s key, and each visitor&apos;s browser checks it against <code>/v1/attestation/public-key</code>. The signature covers the fixed prefix <code>agentverify-agent-profile-v1</code> plus the statement with keys sorted, so it can be checked offline and can&apos;t be mistaken for a scan attestation.</li>
              </ul>
              <CodeBlock>{`GET /v1/agents/{slug}             # the public statement and its signature
GET /v1/agents/{slug}/badge.svg   # live badge for a README or website`}</CodeBlock>
            </Section>

            <Section id="npm" title="npm Installation">
              <p>Package: <a href="https://www.npmjs.com/package/agentverify" target="_blank" rel="noreferrer" className="underline">agentverify</a> on the public npm registry.</p>
              <CodeBlock>{`npm install -g agentverify
# or run without installing
npx agentverify scan . --key av_your_key`}</CodeBlock>
              <p>Requires Node.js 18 or later. The package ships both CommonJS and ESM builds and TypeScript types; it has no dependency on this monorepo &mdash; it works standalone in any project.</p>
            </Section>

            <Section id="authentication" title="Authentication">
              <p>Sign up with email/password or Google. Forgot your password? Use <strong>Forgot password?</strong> on the sign-in form &mdash; if an account exists for that email, a reset link is sent. For account-security reasons, the response is identical whether or not the email is registered.</p>
              <p>API keys are generated per-account from <strong>Dashboard &rarr; API access</strong>. Regenerating a key immediately revokes the previous one.</p>
            </Section>

            <Section id="workspaces" title="Workspaces">
              <p>A <strong>workspace</strong> (also called an organization) is a shared context multiple people can belong to, with its own members, roles, audit log, and integration settings &mdash; separate from your personal account, which continues to work exactly as before if you never create one. Scans, reports, and API keys stay tied to your own account either way; a workspace adds a <em>shared view</em> on top: who else can see what, and a record of what happened.</p>

              <p><strong>Why a team uses one:</strong> a solo account has no concept of teammates. A workspace lets a security lead invite the rest of the team, see every member&apos;s scan activity in one audit log, and (as an Owner or Admin) enforce who can invite others, change policies, or configure integrations &mdash; without sharing a single login.</p>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">Roles</h3>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <th className="py-1.5 pr-4 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Role</th>
                    <th className="py-1.5 pr-4 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Scan, view &amp; share reports</th>
                    <th className="py-1.5 pr-4 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Invite / manage members</th>
                    <th className="py-1.5 pr-4 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Policies, integrations &amp; webhooks</th>
                    <th className="py-1.5 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Billing &amp; delete workspace</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-semibold">Owner</td><td className="py-1.5 pr-4">Yes</td><td className="py-1.5 pr-4">Yes, incl. changing roles</td><td className="py-1.5 pr-4">Yes</td><td className="py-1.5">Yes</td></tr>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-semibold">Admin</td><td className="py-1.5 pr-4">Yes</td><td className="py-1.5 pr-4">Yes, cannot change roles</td><td className="py-1.5 pr-4">Yes</td><td className="py-1.5">No</td></tr>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-semibold">Member</td><td className="py-1.5 pr-4">Yes</td><td className="py-1.5 pr-4">View only</td><td className="py-1.5 pr-4">View only</td><td className="py-1.5">No</td></tr>
                  <tr><td className="py-1.5 pr-4 font-semibold">Viewer</td><td className="py-1.5 pr-4">View only</td><td className="py-1.5 pr-4">View only</td><td className="py-1.5 pr-4">View only</td><td className="py-1.5">No</td></tr>
                </tbody>
              </table>
              <p>Every role check happens server-side against the role actually stored for your account in that workspace &mdash; the dashboard only hides buttons you can&apos;t use, it never grants anything on its own.</p>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">Creating a workspace</h3>
              <p>From <strong>Dashboard &rarr; Workspace</strong>, enter a name and select <strong>Create workspace</strong>. You become its Owner immediately. There&apos;s no limit on how many workspaces you can belong to, and no migration or setup required &mdash; your existing scans and reports are unaffected.</p>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">Managing members</h3>
              <p>An Owner or Admin invites a teammate by email from the Members tab and assigns their role. The invited person must already have an Agent Verify account with that email &mdash; invites don&apos;t currently create an account for someone who hasn&apos;t signed up. Roles can be changed or a member removed at any time (except the Owner, who can&apos;t be demoted or removed through this screen &mdash; a workspace always keeps its Owner).</p>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">API keys and workspaces</h3>
              <p>Your API key (from <strong>Dashboard &rarr; API access</strong>) is tied to your personal account, not to a specific workspace &mdash; there is no separate workspace-owned key today. What a workspace <em>does</em> add: a scan request can optionally include an <code>organizationId</code>, and if your role in that workspace has scan permission, that scan is attributed to the workspace and appears in its Audit Log. This is the real, current mechanism for connecting scan activity to a team &mdash; workspace-issued/rotatable API keys are not implemented yet.</p>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">Audit log</h3>
              <p>The Audit Log tab is a server-written record of what actually happened in the workspace &mdash; never something a client can fabricate or backdate. Every entry the log can show today is one of: a scan completing (with its verdict), an attestation being issued, a policy being applied to a scan, a member being added or removed, a role being changed, or a webhook being created or disabled. It&apos;s searchable and filterable by action type directly in the tab.</p>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">Integrations</h3>
              <p>The Integrations tab lists the real ways to connect Agent Verify to your workflow: <a href="#ci-cd" className="underline">GitHub Actions</a> and the <a href="#cli" className="underline">CLI</a> for CI/CD, and the <a href="#api" className="underline">REST API</a> for custom tooling &mdash; all available today. <a href="#webhooks" className="underline">Webhooks</a> are the newest addition; see the next section for exactly what that means right now.</p>
            </Section>

            <Section id="webhooks" title="Webhooks">
              <p>A webhook lets Agent Verify notify another application automatically when something happens in your workspace &mdash; instead of that application having to repeatedly ask &quot;did anything change yet?&quot;, Agent Verify would push an event to a URL you provide, the moment it happens. Owners and Admins configure webhooks from <strong>Dashboard &rarr; Workspace &rarr; Webhooks</strong>.</p>

              <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }} className="rounded-xl p-4 text-sm">
                <p style={{ color: 'var(--accent-green-text)' }} className="font-semibold">Live since 2.0</p>
                <p className="mt-1.5">Automatic delivery runs in production: a scheduled job sends due deliveries about once a minute, with retries as described below. Every event is also visible in the <a href="#workspaces" className="underline">Audit Log</a>.</p>
              </div>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">How delivery works</h3>
              <p>When one of the events below happens, Agent Verify inserts a durable delivery record (Cloudflare D1) for every active webhook subscribed to it, then a Cron Trigger sweeps for due deliveries roughly every minute and sends a real signed <code>POST</code>. This is not fire-and-forget: every attempt&apos;s outcome (HTTP status, response snippet, error, timestamp) is written back to that same durable record, which is what powers the delivery history and retry described below.</p>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">Supported events</h3>
              <p>A webhook can be subscribed to any of these seven event types &mdash; the exact set the API accepts, no more:</p>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <th className="py-1.5 pr-4 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Event</th>
                    <th className="py-1.5 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Fires when</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">SCAN_COMPLETED</td><td className="py-1.5">A scan attributed to the workspace finishes, regardless of verdict.</td></tr>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">VERIFICATION_PASSED</td><td className="py-1.5">That scan&apos;s verdict was <code>VERIFIED</code>.</td></tr>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">VERIFICATION_FAILED</td><td className="py-1.5">That scan&apos;s verdict was <code>NOT_VERIFIED</code>.</td></tr>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">ATTESTATION_ISSUED</td><td className="py-1.5">A signed attestation was produced for the scan.</td></tr>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">POLICY_APPLIED</td><td className="py-1.5">A policy profile was evaluated against the scan.</td></tr>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">MEMBER_ADDED</td><td className="py-1.5">Someone was invited into the workspace.</td></tr>
                  <tr><td className="py-1.5 pr-4 font-mono">ROLE_CHANGED</td><td className="py-1.5">A member&apos;s role was changed.</td></tr>
                </tbody>
              </table>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">Payload &amp; signature</h3>
              <p>This is exactly what your endpoint receives once delivery is live in production:</p>
              <CodeBlock>{`POST <your endpoint URL>
Content-Type: application/json
Agent-Verify-Signature: t=1735689600,v1=5f4dcc3b5aa765d61d8327deb882cf99...

{
  "eventId": "3fa2c1e0-...",
  "eventType": "VERIFICATION_FAILED",
  "organizationId": "org_abc123",
  "timestamp": "2026-09-02T13:49:12.000Z",
  "data": { "scanId": "REPORT-qhhic9fbkv", "verdict": "NOT_VERIFIED", "score": 30, "fileName": "agent.ts" }
}`}</CodeBlock>
              <p>The <code>Agent-Verify-Signature</code> header carries <code>t=&lt;unix-seconds&gt;,v1=&lt;hex-encoded HMAC-SHA256&gt;</code> &mdash; the same shape Stripe uses for its own webhooks. The signature is computed over <code>{`\${timestamp}.\${rawRequestBody}`}</code> using your webhook&apos;s secret (shown once, at creation &mdash; store it like any other credential). To verify a delivery:</p>
              <CodeBlock>{`const [t, v1] = signatureHeader.split(',').map(p => p.split('=')[1])
const expected = hmacSha256Hex(webhookSecret, \`\${t}.\${rawBody}\`)
if (!timingSafeEqual(v1, expected)) reject('invalid signature')
if (Math.abs(nowInSeconds() - Number(t)) > 300) reject('too old — possible replay')`}</CodeBlock>
              <p><strong>Replay/freshness protection:</strong> implemented in the reference verifier &mdash; a signature older than 5 minutes is rejected as expired, so a captured, valid delivery can&apos;t be replayed indefinitely.</p>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">Expected HTTP behavior, retries &amp; dead-letter</h3>
              <p>Your endpoint should verify the signature, then respond quickly with a <code>2xx</code> status to acknowledge receipt. Anything else (a non-2xx status, a timeout, or a connection error) is treated as a failed attempt and retried with exponential backoff: 1 minute, 5 minutes, 30 minutes, 2 hours, then 12 hours. After 6 total attempts with no <code>2xx</code> response, the delivery becomes a <strong>dead letter</strong> and stops retrying automatically.</p>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">Delivery history &amp; manual retry</h3>
              <p>Every webhook in the Workspace &rarr; Webhooks tab has an expandable delivery history: status (Delivered / Retrying / Failed), attempt count, the last HTTP status or error, and (while retrying) when the next attempt is scheduled. A dead-lettered delivery can be manually retried &mdash; an Owner or Admin&apos;s explicit decision gives it a full fresh attempt cycle, not just one more try. Delivery history never includes the event payload or the signing secret, only attempt/outcome metadata.</p>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">Disabling a webhook</h3>
              <p>An Owner or Admin can disable a webhook at any time from the Webhooks tab &mdash; it stops being active immediately, including any deliveries already queued and waiting for their next retry (disabling is checked again right before every attempt, not just when a delivery is first queued). There is currently no way to permanently delete a webhook or rotate its secret; if a secret is compromised, disable that webhook and create a new one.</p>

              <h3 style={{ color: 'var(--text-primary)' }} className="pt-2 text-sm font-semibold">Security recommendations</h3>
              <ul className="ml-4 list-disc space-y-1">
                <li>Always verify <code>Agent-Verify-Signature</code> before trusting a payload &mdash; never process an unsigned or incorrectly-signed request.</li>
                <li>Reject anything outside the 5-minute timestamp window, even with a valid signature.</li>
                <li>Use an HTTPS endpoint. Plain <code>http://</code> is technically accepted, but a real destination should not accept unencrypted webhook traffic.</li>
                <li>Treat your webhook secret like any other credential &mdash; it&apos;s shown once, at creation, and never displayed again.</li>
                <li>A webhook endpoint can never point at a private/internal address (localhost, RFC1918 ranges, cloud metadata endpoints) &mdash; Agent Verify rejects those at creation time.</li>
              </ul>
            </Section>

            <Section id="api" title="API">
              <p>Authenticated scan endpoint (used by the CLI and SDK):</p>
              <CodeBlock>{`POST https://agentverify-api.agentverify.workers.dev/v1/scan
Authorization: Bearer av_your_key
Content-Type: application/json

{ "content": "<agent code or config>", "fileName": "agent.ts" }`}</CodeBlock>
              <p>Responses include the full scan result (verdict, riskScore, findings, categoryScores, bom, threatCategories, metadata) plus <code>reportId</code>, <code>saved</code>, and <code>reportUrl</code> when a report was persisted. A <code>429</code> response means your plan&apos;s monthly scan quota (10 scans/month on Free, 100/month on Pro) has been reached. A <code>401</code> means the key is missing, malformed, disabled, or revoked.</p>
              <p>The Worker also serves a live SVG badge at <code>GET /v1/badge/:reportId</code> for saved reports, and the billing endpoints used by the dashboard (<code>/v1/billing/status</code>, <code>/checkout</code>, <code>/portal</code>) which require a signed-in Firebase session, not an API key.</p>
            </Section>

            <Section id="owasp-profile" title="OWASP Agentic Skills Profile">
              <p>Assess an agent skill package against the OWASP Agentic Skills Top 10. Profile <code>owasp-agentic-skills-2026</code> implements three controls &mdash; <strong>AST02</strong> Supply Chain Compromise, <strong>AST03</strong> Over-Privileged Skills, and <strong>AST04</strong> Insecure Metadata. AST01 and AST05&ndash;AST10 are always returned as <code>NOT_ASSESSED</code>, which is not a pass. See a <Link href="/owasp-agentic-skills" className="underline">sample assessment</Link>.</p>
              <p>Assessed against the OWASP Agentic Skills Top 10 (CC-BY-SA-4.0) at a pinned upstream commit. This is not an OWASP certification or endorsement.</p>
              <p><strong>Statuses.</strong> Each control, and each of its checks, is exactly one of:</p>
              <ul className="ml-4 list-disc space-y-1">
                <li><code>EVIDENCE_OBSERVED</code> &mdash; evidence supporting the expected security property was observed.</li>
                <li><code>GAP_IDENTIFIED</code> &mdash; evidence of a security gap was observed.</li>
                <li><code>NOT_ASSESSED</code> &mdash; there was not enough evidence to reach a determination.</li>
              </ul>
              <p><strong>Versions.</strong> <code>1.0.0-alpha.1</code> is the version of the OWASP profile mapping, and <code>1.1.0</code> is the assessment schema. Neither is the Agent Verify product version.</p>

              <p><strong>CLI</strong> &mdash; scans a directory and prints the assessment (<code>--json</code> prints the service response unmodified). A <code>GAP_IDENTIFIED</code> result is a normal result and exits <code>0</code>; execution errors exit <code>3</code>. The CLI does not request signing.</p>
              <CodeBlock>{`agentverify scan ./my-skill --profile owasp-agentic-skills-2026 --key av_your_key`}</CodeBlock>

              <p><strong>API</strong> &mdash; the same <code>/v1/scan</code> endpoint with a <code>profile</code> and the package files. Add <code>&quot;attest&quot;: true</code> for a signed assessment.</p>
              <CodeBlock>{`POST https://agentverify-api.agentverify.workers.dev/v1/scan
Authorization: Bearer av_your_key
Content-Type: application/json

{
  "profile": "owasp-agentic-skills-2026",
  "files": [{ "path": "SKILL.md", "content": "..." }],
  "attest": true
}`}</CodeBlock>
              <p>A <code>200</code> response is <code>{`{ profile, assessment, attestation, saved: false }`}</code>. <code>attestation</code> is <code>null</code> unless you asked for signing; a signed response also carries <code>bundleVersion</code> (<code>&quot;1.0.0&quot;</code>). Profile assessments are not saved as reports.</p>

              <p><strong>Signing.</strong> A signature proves this exact assessment was issued by Agent Verify and has not been altered. It does not independently prove that every finding is correct or complete. The signing key is published on the <Link href="/profile-attestation" className="underline">signing key page</Link> and at <code>GET /v1/profile-attestation/public-key</code>; verify against that key, not the key inside the bundle.</p>
              <p><strong>Metering.</strong> A completed profile assessment uses one scan from your monthly quota, signed or unsigned. A request rejected before assessment (malformed, too large, unsafe package, over quota) uses none. If the assessment completes but signing then fails, that one scan is still used, and a retry is a new request.</p>

              <p><strong>Errors.</strong></p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr style={{ borderBottom: '1px solid var(--border)' }}><th className="py-1.5 pr-4 text-left">Status</th><th className="py-1.5 text-left">Meaning</th></tr></thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">400 / 413</td><td className="py-1.5">The request could not be read, or the package is too large.</td></tr>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">401</td><td className="py-1.5">Missing, malformed, or revoked credentials.</td></tr>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">422</td><td className="py-1.5">The package, or the assessment, could not be admitted &mdash; for example an unsafe file path. A signed request that cannot be signed is also refused here rather than returned unsigned.</td></tr>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">429</td><td className="py-1.5">Monthly scan quota reached, or too many profile assessments this hour.</td></tr>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4 font-mono">503</td><td className="py-1.5">Signing is currently unavailable. Retry, or request an unsigned assessment.</td></tr>
                    <tr><td className="py-1.5 pr-4 font-mono">500</td><td className="py-1.5">Internal failure. The response never includes internal detail.</td></tr>
                  </tbody>
                </table>
              </div>
            </Section>

            <Section id="ci-cd" title="CI/CD & GitHub Actions">
              <p>Run Agent Verify as a required PR check:</p>
              <CodeBlock>{`- uses: AI-Blockchain-Ventures/agentverify@v2
  with:
    path: ./agents
    api-key: \${{ secrets.AGENTVERIFY_API_KEY }}
    format: text`}</CodeBlock>
              <p>Or call the CLI directly in any workflow:</p>
              <CodeBlock>{`- run: npx --yes agentverify scan ./agents --ci
  env:
    AGENTVERIFY_API_KEY: \${{ secrets.AGENTVERIFY_API_KEY }}`}</CodeBlock>
              <p>Add the job to branch protection so a non-zero exit blocks merge. Full reference: <a href="https://github.com/AI-Blockchain-Ventures/agentverify/blob/main/docs/github-action.md" target="_blank" rel="noreferrer" className="underline">docs/github-action.md</a>.</p>
            </Section>

            <Section id="scan-results" title="Scan Results">
              <p>Every result carries <code>schemaVersion</code>, a stable machine-safe <code>verdict</code> (<code>VERIFIED</code> / <code>NOT_VERIFIED</code> / <code>NOT_ASSESSED</code>), a <code>riskScore</code> (0&ndash;100), <code>riskLevel</code>, a <code>confidence</code> score, category scores for Protocol Compliance and Security Controls, a findings array, a Runtime Bill of Materials, and scan metadata (scanner version, timestamp, duration, detected language/framework).</p>
            </Section>

            <Section id="security-score" title="Security Score">
              <p>The score starts at 100 and is reduced by weighted findings: &minus;20 per critical finding, &minus;10 per high, &minus;5 per medium (low findings don&apos;t subtract points but still appear in the report). Broad/wildcard tool or permission access caps the score at 65 regardless of other findings. A <code>VERIFIED</code> verdict additionally requires zero critical findings, at most one high finding, no broad permissions, and request-authorization checks that match what the agent can do. A <strong>read-only</strong> agent (it reads and answers, but changes nothing) needs nothing extra: missing request signing is shown as a low-severity suggestion. An agent that <strong>takes actions</strong> (edits files or data, sends messages or emails, runs commands) needs signed, replay-protected, fail-closed requests <em>or</em> a human approval step. A <strong>high-impact</strong> agent (moves money, issues refunds, deploys, deletes users, or holds broad permissions) needs signed requests, or human approval plus an audit log. Any signing method counts (HMAC, JWT, A2SPA or your own); A2SPA is not required.</p>
              <p>This is a heuristic, evidence-based score, not a guarantee. See <a href="#limitations" className="underline">Limitations</a>.</p>
            </Section>

            <Section id="findings" title="Findings">
              <p>Each finding includes a stable <code>code</code>, severity (<code>critical</code>/<code>high</code>/<code>medium</code>/<code>low</code>), category (A or B), a plain-language description of what was found and why it matters, a line number when locatable, a plain-English &quot;what an agent could do because of this&quot; note, a recommended fix, an <strong>evidence type</strong>, and &mdash; where relevant &mdash; mappings to OWASP LLM Top 10, NIST AI RMF, and SOC 2 controls. Findings that reference a detected secret show a redacted preview (e.g. <code>api_key: &quot;sk_l****&quot; (redacted)</code>) &mdash; the live value is never included in a report. Named, higher-confidence patterns are detected for OpenAI/Anthropic/AWS/GitHub/Stripe/Slack keys, private key blocks, and database URLs with embedded credentials, in addition to a generic key/password/token pattern.</p>
              <p>Every finding also carries an <strong>evidence type</strong> so a heuristic guess is never presented as an established fact:</p>
              <ul className="ml-4 list-disc space-y-1">
                <li><strong>Definite</strong> &mdash; a concrete pattern was matched (a literal wildcard permission, a literal secret literal).</li>
                <li><strong>Heuristic</strong> &mdash; inferred from the absence of an expected pattern, or contextual keyword co-occurrence. Can under- or over-detect if a control is implemented in a way the scanner doesn&apos;t recognize.</li>
                <li><strong>Informational</strong> &mdash; a neutral observation, not itself good or bad.</li>
              </ul>
            </Section>

            <Section id="capabilities-mcp" title="Capabilities, MCP, and Blast Radius">
              <p><strong>Capabilities</strong> answer &quot;what could this agent actually do if compromised?&quot; &mdash; read/write/delete files, execute commands, deploy software, access/modify databases, send email/messages, transfer money, issue refunds, touch crypto wallets, reach cloud infrastructure, create/delete users, or call external APIs. Each capability is derived only from concrete evidence in the submitted content, with its own confidence level &mdash; never guessed from a tool name alone.</p>
              <p><strong>MCP (Model Context Protocol)</strong> detection identifies MCP server configuration, known server/tool categories (filesystem, shell, database, GitHub, Slack, email, browser automation, payments, docker, memory), and builds an Agent &rarr; MCP Server &rarr; Tool &rarr; Potential Action chain when there is real evidence. An MCP integration with an unidentified server is reported as exactly that &mdash; &quot;Unknown MCP server&quot; &mdash; never invented.</p>
              <p><strong>Potential Blast Radius</strong> surfaces dangerous <em>combinations</em> of capabilities that matter more than any single permission &mdash; e.g. filesystem write + shell execution, or a payment capability with no visible destination constraint or human approval step. This never claims an exploit exists, only that the combination could allow the stated impact if the agent is compromised or misused.</p>
            </Section>

            <Section id="catalog" title="Verification Check Catalog">
              <p>Agent Verify runs <strong>124 distinct, independently-tested verification checks</strong> (48 of them new in v2.0 &mdash; MCP tool poisoning, hidden characters, tool shadowing, risky MCP server setups, payments and deletions without limits or approval, personal data sent to models, retrieval without a per-customer filter, AI agents in CI, and framework packs for LangChain, LangGraph, CrewAI, AutoGen, LlamaIndex, the OpenAI Agents SDK, the Claude Agent SDK and Claude Code, the Vercel AI SDK, Semantic Kernel, smolagents and Google ADK). &mdash; not a marketing round number. Each check has a stable ID (e.g. <code>AV-SECRET-003</code>, <code>AV-MCP-005</code>), a category, severity, detection type, and its own regression test asserting it actually fires. Every check the scanner can produce is cross-checked in both directions against a real test suite: no catalog entry exists without a working code path, and no working code path exists without a catalog entry. Every check has its own help page with what it means and how to fix it: see the <Link href="/checks" className="font-semibold text-[color:var(--accent-purple-text)]">check library</Link>.</p>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <th className="py-1.5 pr-4 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Category</th>
                    <th className="py-1.5 text-left font-semibold" style={{ color: 'var(--text-primary)' }}>Checks</th>
                  </tr>
                </thead>
                <tbody>
                  {[['Runtime', 29], ['Secrets', 26], ['MCP', 18], ['Permissions', 12], ['Human oversight', 10], ['Network', 7], ['Tools', 6], ['Dependencies', 5], ['Execution authorization', 4], ['Identity', 4], ['Auditability', 3]].map(([label, count]) => (
                    <tr key={label as string} style={{ borderBottom: '1px solid var(--border)' }}><td className="py-1.5 pr-4">{label}</td><td className="py-1.5 font-mono">{count}</td></tr>
                  ))}
                </tbody>
              </table>
              <p>Beyond the 124 checks, the scanner separately runs 19 capability detectors (what an agent can do), 10 MCP tool classifiers, 8 capability-chain (&quot;blast radius&quot;) combination rules, and 14 threat-category assessments &mdash; these are classification/context systems, not pass/fail checks, and are counted separately so the 124 stays an honest number of real, distinct checks rather than an inflated one.</p>
            </Section>

            <Section id="taxonomy" title="Risk Taxonomy">
              <p>Findings are tagged with one of <strong>11 technical security categories</strong> (Identity, Permissions, Tools, MCP, Execution Authorization, Secrets, Runtime, Network, Dependencies, Auditability, Human Oversight) &mdash; this is the ground truth every finding, check, and report is built from. For a non-technical audience, those 11 categories group into <strong>7 executive families</strong>, derived from the same tags (never assigned separately, so the two views can never contradict each other):</p>
              <ul className="ml-4 list-disc space-y-1">
                <li><strong>Identity &amp; Access</strong> &mdash; Identity, Permissions</li>
                <li><strong>Tools &amp; Capabilities</strong> &mdash; Tools, MCP</li>
                <li><strong>Execution Security</strong> &mdash; Execution Authorization</li>
                <li><strong>Secrets &amp; Data</strong> &mdash; Secrets</li>
                <li><strong>Runtime &amp; Network</strong> &mdash; Runtime, Network</li>
                <li><strong>Supply Chain</strong> &mdash; Dependencies</li>
                <li><strong>Oversight &amp; Auditability</strong> &mdash; Auditability, Human Oversight</li>
              </ul>
            </Section>

            <Section id="report-types" title="Report Types">
              <p>Every report is built from one canonical scan result &mdash; the same verdict, score, and findings, rendered six different ways for six different audiences, all from the exact same evidence, each in its own component (<code>apps/web/src/components/report/views/</code>). Switch between them with the tabs at the top of any report:</p>
              <ul className="ml-4 list-disc space-y-1">
                <li><strong>Executive</strong> &mdash; a 60-second read for a CEO, CISO, CTO, buyer, or investor: an explicit <strong>deployment recommendation</strong> (<code>DEPLOY</code> / <code>DEPLOY WITH CONDITIONS</code> / <code>DO NOT DEPLOY</code> / <code>NOT ASSESSED</code>, derived only from the verdict and critical/high finding counts &mdash; never a separately-invented judgment), the specific <strong>deployment blockers</strong> when it isn&apos;t a clean DEPLOY, top risks, what to fix first, and a <strong>posture trend</strong> (Improving / Degrading / Unchanged) computed from your real scan history &mdash; shown honestly as &quot;No prior scan available&quot; rather than a guess when there is nothing to compare against.</li>
                <li><strong>Security</strong> &mdash; answers &quot;where can this agent hurt us?&quot;: attack surface, capabilities/privileges, MCP/tool exposure, capability chains (real evidence-based combinations, surfaced as &quot;top attack paths&quot; &mdash; never a fabricated one), credential/secret exposure, human-approval and authorization gaps, and a prioritized remediation plan.</li>
                <li><strong>Developer</strong> &mdash; action-oriented, for every finding: rule/check ID, severity, confidence, file/line (explicitly &quot;Not available&quot; when the content doesn&apos;t make one locatable, never guessed), technical reason, exact remediation, example fix code when one is real, how to verify the fix (re-scan and confirm that rule ID no longer fires), and a machine-readable remediation metadata block for tooling.</li>
                <li><strong>Compliance</strong> &mdash; a real evidence-mapping engine, not a re-render of finding labels. See <a href="#compliance" className="underline">Compliance Mapping</a> below.</li>
                <li><strong>AI / JSON</strong> &mdash; the stable, schema-versioned machine-readable report for CI/CD, SIEM, and API clients.</li>
                <li><strong>Full Technical</strong> &mdash; essentially everything Agent Verify knows about the scan in one place, without exposing the detection engine&apos;s internal implementation.</li>
              </ul>
              <p style={{ color: 'var(--text-muted)' }} className="text-xs">All six are proven distinct from the same evidence object by a real automated test (<code>apps/web/test/sixViewContract.test.mjs</code>), which server-renders every view and asserts each one shows the fields specific to it and none of the fields that belong only to another view.</p>
            </Section>

            <Section id="reports" title="Reports">
              <p>A report page shows the verdict, score, category breakdown, threat-category assessment, prioritized fix plan, individual findings with evidence, compliance mapping, and the Runtime Bill of Materials. Reports created via the CLI/API are stored separately from dashboard (browser) reports so their provenance (<code>source: cli</code> vs <code>dashboard</code>) is always visible on the report itself.</p>
            </Section>

            <Section id="sharing" title="Sharing Reports">
              <p>Reports are private by default. The owner makes a report public with <strong>Make public &amp; copy link</strong> at the top of the report, which makes it reachable at its canonical URL without signing in; <strong>Make private</strong> immediately revokes that access. Anyone who can edit the report can regenerate its content by re-scanning, which produces a new report ID and URL &mdash; the old link is unaffected. Password-protected sharing is not implemented yet; the UI will not claim it works until a server can verify a password before releasing report content.</p>
            </Section>

            <Section id="json-output" title="JSON Output">
              <CodeBlock>{`agentverify scan ./agents --json > results.json`}</CodeBlock>
              <p>Produces <code>{`{ results: [...], summary: { total, verified, notVerified, notAssessed, errors } }`}</code> for CI systems, dashboards, or custom tooling.</p>
            </Section>

            <Section id="schema" title="JSON Schema">
              <p>The AI/JSON report view is validated against a documented JSON Schema (<code>packages/scanner/schema/report.schema.json</code>, draft-07) checked into the repository, including negative tests that confirm it actually rejects invalid data. Field names match the scanner&apos;s real output exactly: <code>schemaVersion</code>, <code>reportId</code> (referred to as scanId), <code>verdict</code>, <code>riskScore</code>, <code>scoreFormula</code>, <code>findings</code> (each with a stable <code>code</code>), <code>securityCategories</code>, <code>capabilities</code> (consequential capabilities), <code>mcpExposures</code> (MCP servers/tools), <code>capabilityChains</code>, <code>securityControlsDetected</code>, <code>bom</code> (runtime bill of materials &mdash; the closest field to a general permissions/tools summary), <code>notDetermined</code>, and <code>metadata.scannerVersion</code> (also referred to as &quot;ruleset version&quot; &mdash; the scanner ships as one versioned unit with its detection rules, so there is no separately-versioned ruleset artifact). A <code>comparisonSummary</code> is included only when you supply a previous scan to compare against &mdash; a single scan has nothing to compare on its own.</p>
            </Section>

            <Section id="compliance" title="Compliance Mapping">
              <p>The Compliance view is a real evidence-mapping engine (<code>apps/web/src/lib/complianceMapping.ts</code>) between canonical scan evidence and framework controls &mdash; <strong>OWASP LLM Top 10</strong>, <strong>NIST AI Risk Management Framework</strong> (GOVERN/MAP/MEASURE/MANAGE function citations), and <strong>SOC 2 Trust Services Criteria</strong> &mdash; not a re-render of finding labels. Every control gets exactly one of four statuses, and the wording <strong>&quot;compliant&quot;, &quot;certified&quot;, or &quot;passed compliance&quot; is never used anywhere</strong> in this view (enforced by a real test):</p>
              <ul className="ml-4 list-disc space-y-1">
                <li><strong>GAP_IDENTIFIED</strong> &mdash; a real finding fired in this scan and its own citation implicates this control. Always traceable to that exact finding.</li>
                <li><strong>EVIDENCE_OBSERVED</strong> &mdash; a narrow, explicitly-documented case: the scanner ran its complete check set for a security category and found nothing wrong (e.g. all 12 secret-detection checks found no exposed credential). Real, checked, negative-result evidence &mdash; always shown at medium confidence, never high, because a clean static scan still isn&apos;t a guarantee.</li>
                <li><strong>NOT_ASSESSED</strong> &mdash; this scan produced no evidence either way for a real, known control. This is not the same as passing, and is shown explicitly rather than omitted.</li>
                <li><strong>NOT_APPLICABLE</strong> &mdash; reserved for a control that is structurally impossible for static code analysis to ever assess, when one is genuinely determinable as such.</li>
              </ul>
              <p>A control can never become GAP_IDENTIFIED or EVIDENCE_OBSERVED merely because a tag string exists somewhere &mdash; both require real backing evidence (a firing finding, or a genuinely <code>strong</code> category status), proven by a dedicated regression test (<code>apps/web/test/complianceMapping.test.mjs</code>) that specifically checks an unrelated strong category can never leak evidence onto a different control. This does not constitute a compliance certification of any kind.</p>
            </Section>

            <Section id="integrity" title="Report Integrity">
              <p>Every report can carry a SHA-256 hash of its canonical evidence fields (verdict, score, findings, capabilities, MCP exposures, BOM, and related scan output &mdash; not presentation/sharing state like public/private visibility, which is expected to change after a scan). Recomputing the hash from the currently-stored evidence and comparing it to the stored hash tells you whether that data has changed since it was hashed.</p>
              <p><strong>What this proves:</strong> the evidence fields are byte-identical to what was hashed at scan time. <strong>What this does not prove:</strong> that the scan itself was accurate (a wrong scan hashes just as cleanly as a correct one), and it is not a cryptographic signature or a third-party-verifiable attestation &mdash; there is no private key or external timestamping authority involved. Anyone with write access to the underlying data store could recompute and overwrite the hash alongside the data, so this defends against accidental corruption or a partial/naive tamper, not a fully compromised backend acting deliberately. Agent Verify does not claim reports are &quot;immutable&quot; anywhere in the product &mdash; this is hash verification, described exactly as what it is.</p>
            </Section>

            <Section id="benchmark" title="Benchmark Methodology">
              <p>Scan-duration numbers are measured, not asserted: <code>packages/scanner/benchmark/benchmark.mjs</code> runs the real <code>scan()</code> function 30 times against four representative synthetic fixture sizes (small ~200B, medium ~8KB, large ~100KB, very-large ~2.3MB &mdash; past the scanner&apos;s internal truncation limit) and reports median, p95, fastest, and slowest wall-clock time. As measured: a small agent file scans in a fraction of a millisecond; a 100KB file in single-digit milliseconds; a 2.3MB file (larger than any realistic single agent module, and past the point the scanner truncates for safety) in roughly 100&ndash;125ms. The scan computation itself is not the bottleneck in any realistic use of the product &mdash; network transfer and the CLI/API round-trip dominate end-to-end time, and those depend on your network conditions, not on the scanner.</p>
            </Section>

            <Section id="a2spa" title="A2SPA Checks">
              <p>A2SPA (execution-time authorization) findings check whether an agent&apos;s consequential actions are protected by: a cryptographic signature over the execution request, a per-request nonce (replay protection), a timestamp/expiry window, fail-closed behavior when verification fails, and a scoped (non-wildcard) permission model. Agent Verify detects whether this evidence is present in the submitted code &mdash; it does not itself sign or verify production traffic.</p>
              <p>Each report carries an overall A2SPA status, deliberately conservative &mdash; <strong>mentioning &quot;A2SPA&quot; by name in a comment or string is never treated as evidence</strong>; only an actual signature/verification code pattern counts:</p>
              <ul className="ml-4 list-disc space-y-1">
                <li><strong>Detected</strong> &mdash; all five controls show real code-pattern evidence.</li>
                <li><strong>Partially detected</strong> &mdash; some but not all controls show evidence.</li>
                <li><strong>Not detected</strong> &mdash; none of the five controls show evidence.</li>
                <li><strong>Cannot determine</strong> &mdash; there wasn&apos;t enough execution context to assess anything.</li>
              </ul>
            </Section>

            <Section id="comparison" title="Scan-to-Scan Comparison">
              <p>When you scan the same agent again (matched by agent name, falling back to file name, within your own account), the report shows what changed since the previous scan: score delta, verdict change, new vs. resolved findings, capability and MCP exposure changes, and risk-relevant configuration changes. Findings are matched by their stable <code>code</code> only &mdash; never by title text or evidence content &mdash; so two unrelated findings are never falsely merged, and the same finding is still recognized as unchanged even if its evidence shifted slightly.</p>
            </Section>

            <Section id="controls-detected" title="Security Controls Detected">
              <p>Reports don&apos;t only list what&apos;s wrong. A &quot;Security Controls Detected&quot; section lists real positive signals already present in the code (scoped permissions, human approval gates, audit logging, rate limiting, and others) &mdash; never awarded without matching evidence. Every report also includes a &quot;What Agent Verify Could Not Determine&quot; section stating the specific limits of static analysis for that scan (runtime-only behavior, dynamically granted permissions, external policy, production network ACLs, and similar).</p>
            </Section>

            <Section id="rbom" title="Runtime Bill of Materials">
              <p>Where detectable from the submitted content, each report shows: detected language, framework (LangChain, AutoGen, CrewAI, OpenAI, Anthropic, LlamaIndex, Haystack), platform, agent name, tool access level, credential exposure, memory persistence, audit logging, human approval gates, rate limiting, prompt-injection surface, and delegation scope. Fields Agent Verify cannot determine from the submitted content are shown as <strong>Unknown</strong> or <strong>Not Detected</strong> &mdash; never guessed.</p>
            </Section>

            <Section id="formats" title="Supported Formats">
              <p>The CLI scans <code>.js</code>, <code>.ts</code>, <code>.py</code>, <code>.json</code>, <code>.yaml</code>, <code>.yml</code>, <code>.md</code>, <code>.mjs</code>, and <code>.cjs</code> files, skipping <code>node_modules</code>, <code>.git</code>, build output, and coverage directories. The web scanner accepts pasted text or a single uploaded file of the same types.</p>
            </Section>

            <Section id="limitations" title="Limitations">
              <ul className="ml-4 list-disc space-y-2">
                <li>Agent Verify performs <strong>static</strong> analysis of submitted content. It does not execute your agent, and it cannot see behavior that only exists at runtime or in code that wasn&apos;t submitted.</li>
                <li>Findings are evidence-based and heuristic. A clean report is not a guarantee of safety, and a finding is not proof of exploitation &mdash; both should be read as signals, not deterministic facts.</li>
                <li><code>NOT ASSESSED</code> means there wasn&apos;t enough agent execution context to issue a verdict &mdash; it must never be read as, or presented as, <code>VERIFIED</code>.</li>
                <li>Dashboard, CLI and API scans all run and are saved on the server. Fix &amp; re-check results are not saved as reports until you save them as a new scan.</li>
                <li>The coding-agent guard checks commands and paths against rules; it is not a sandbox. See <a href="#coding-agents" className="underline">Coding Agents</a>.</li>
                <li>Detected secrets are redacted in every report; Agent Verify does not store or display live credential values.</li>
              </ul>
            </Section>

            <Section id="troubleshooting" title="Troubleshooting">
              <ul className="ml-4 list-disc space-y-2">
                <li><strong>&quot;API key required&quot;</strong> &mdash; pass <code>--key</code> or set <code>AGENTVERIFY_API_KEY</code>.</li>
                <li><strong>&quot;Invalid or unauthorized Agent Verify API key&quot;</strong> &mdash; the key is missing, malformed, disabled, or was regenerated (which revokes the old key). Generate a fresh key from the dashboard.</li>
                <li><strong>HTTP 429 / &quot;Monthly scan quota exceeded&quot;</strong> &mdash; you&apos;ve used your plan&apos;s scans for the current month. Upgrade to Pro or wait for the next billing month.</li>
                <li><strong>No agent files found</strong> &mdash; the directory has no files with a supported extension; scan a specific file with <code>--file</code>.</li>
                <li><strong>Exit code 3 in CI</strong> &mdash; this is an execution error (key/network/file), not a failed agent. Fix the pipeline configuration, not the agent.</li>
              </ul>
            </Section>

            <Section id="faq" title="FAQ">
              <p><strong>Does Agent Verify run my agent&apos;s code?</strong> No. Analysis is static; your code is inspected, not executed.</p>
              <p><strong>Can a report be forged or edited after it&apos;s created?</strong> The database rules stop anyone, including the report&apos;s owner, from changing a saved report&apos;s verdict, score, or findings; only visibility (public/private) can change afterward. Each report also carries a SHA-256 hash of its evidence, so a changed report no longer matches its hash. Someone with direct administrator access to the database could still edit a report and recompute the hash, so the hash is a tamper check, not a signature.</p>
              <p><strong>What happens to scans over my plan&apos;s limit?</strong> The API returns <code>429</code> and no scan is performed or counted against your quota.</p>
              <p><strong>Is the scanner open source?</strong> The web app, CLI, and Worker API are open source. The detection engine (<code>@agentverify/scanner</code>) is proprietary and lives only in the private build behind the API &mdash; the published CLI package is a pure HTTP client and does not bundle it.</p>
              <p><strong>Is an OWASP Agentic Skills assessment a certification?</strong> No. It is an assessment against the OWASP Agentic Skills Top 10, using evidence Agent Verify observed in your package. Controls that are not implemented are shown as not assessed, which is not a pass, and the result is not an OWASP certification or endorsement.</p>
              <p><strong>Does the CLI send my code anywhere?</strong> Yes &mdash; each scanned file&apos;s content is sent to the Agent Verify API over HTTPS to be analyzed server-side; nothing is scanned locally by the CLI itself. Don&apos;t scan files containing production secrets you aren&apos;t comfortable transmitting.</p>
            </Section>
          </div>
        </div>
      </div>
    </main>
  )
}
