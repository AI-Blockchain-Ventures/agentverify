import Link from 'next/link'
import type { Metadata } from 'next'
import { pageMetadata } from '@/lib/seo'
import { APP_VERSION_SHORT } from '@/lib/release'
import { checkLibrary } from '@/lib/checkLibrary'
import { mcpSafety } from '@/lib/mcpSafety'

const newChecks = checkLibrary.checks.filter(c => c.addedIn === '2.0.0').length

export const metadata: Metadata = pageMetadata(
  '/whats-new',
  "What's new in Agent Verify 2.6",
  `Agent Verify 2.6: answer your AI from your phone, stop every AI with one button, connect a computer with no key to copy, a "Safe to ship?" check for the project your AI built, more coding agents and stronger secret-leak protection. Plus everything from 2.2–2.5: the Claude Code plugin, attack tests with real trap pages, the guard for Claude Code and Cursor, company rules, 18 OWASP-mapped injection tests and verified agent profiles — and ${checkLibrary.total} checks from 2.0.`,
)

type Item = { title: string; text: string; href: string; cta: string; badge?: string }

const GROUPS: Array<{ title: string; intro: string; items: Item[] }> = [
  {
    title: 'New in 2.6',
    intro: 'Approve risky moves from anywhere, stop everything in one tap, and check what your AI built before you ship it.',
    items: [
      { title: 'Answer your AI from your phone', text: 'When an AI coding agent needs a person and nobody is at the computer, it pauses and your phone buzzes. You see which AI is asking, what it wants to do and the exact command — tap Allow or Block. No app store download; it uses your phone’s browser.', href: '/approve-ai-from-phone', cta: 'See how it works', badge: '2.6' },
      { title: 'Stop all AIs with one button', text: 'One tap blocks every connected AI at its next action until you let them work again. For the moment you realise something is going wrong and want everything to stop now.', href: '/docs#coding-agents', cta: 'How it works', badge: '2.6' },
      { title: 'Connect a computer — no key to copy', text: 'Tell your AI to set it up; it shows you one link, you press Connect, and that computer’s guard reports to your dashboard. No API key to copy or paste.', href: '/docs#cli', cta: 'Set it up', badge: '2.6' },
      { title: 'Safe to ship?', text: 'npx agentverify ship checks the project your AI built for leaked keys and other risks and gives one plain answer — Safe to ship, or the few things to fix first. It exits non-zero when it isn’t, so you can gate a deploy on it. Also on the dashboard under Scan.', href: '/docs#cli', cta: 'Check your project', badge: '2.6' },
      { title: 'More coding agents, stronger secret protection', text: 'Agent Guard now also sets up and protects Codex, Gemini CLI, Antigravity, Continue and Roo, and blocks more ways an agent can read your .env or send a key out.', href: '/docs#coding-agents', cta: 'See the list', badge: '2.6' },
    ],
  },
  {
    title: 'New in 2.2 to 2.5',
    intro: 'Install the guard in one step, and try to break your own agents before attackers do.',
    items: [
      { title: 'Agent Guard as a Claude Code plugin', text: 'Install it from inside Claude Code with one line: /plugin install agent-guard --marketplace AI-Blockchain-Ventures/agentverify. It checks every action and blocks leaking keys, deleting your files and hidden instructions. Free, and it runs on your computer.', href: '/docs#coding-agents', cta: 'Install the plugin', badge: '2.5' },
      { title: 'Attack-test your own chat agent', text: 'npx agentverify attack <your agent\'s URL> sends 21 prompt-injection and data-leak attacks, mapped to OWASP, and shows which ones your agent falls for. Agents on your own computer need no setup.', href: '/docs#attack-testing', cta: 'Run the attacks', badge: '2.2' },
      { title: 'Real trap pages', text: 'Some attacks hide instructions in a real web page or README on our server. If your agent follows them and calls our address, you see the proof: the time and size of what it sent. We never keep the contents.', href: '/docs#attack-testing', cta: 'How the traps work', badge: '2.3' },
      { title: 'Gemini CLI and Antigravity', text: 'Agent Guard now also protects Google\'s Gemini CLI and Antigravity. The setup guide finds them and turns the guard on, or run npx agentverify protect gemini / protect antigravity.', href: '/docs#coding-agents', cta: 'Set it up', badge: '2.5' },
      { title: 'Check your MCP servers', text: 'npx agentverify check-mcp (and the setup guide) looks at the MCP servers already set up in Claude Code, Claude Desktop, Cursor, Codex, Gemini CLI and Windsurf and flags keys saved in plain text, plain-http servers, whole-disk access and packages that update themselves. It runs on your computer; nothing is sent.', href: '/docs#cli', cta: 'See the command', badge: '2.5' },
      { title: 'Share your result', text: 'The coding-agent trap report ends with a link to share how your agent did, and you can add a Protected by Agent Guard badge to your README.', href: '/share/guard-stopped', cta: 'See a shared result', badge: '2.5' },
      { title: 'A practice trap for coding agents', text: 'npx agentverify attack-coding makes a small project with planted instructions that try to get Claude Code, Cursor or Codex to leak a fake key. Ask your agent to set it up, then see what it did and what the guard stopped.', href: '/docs#attack-testing', cta: 'Test your coding agent', badge: '2.4' },
    ],
  },
  {
    title: 'Catch more',
    intro: 'Deeper coverage for the way agents are built today.',
    items: [
      { title: `${newChecks} new checks — ${checkLibrary.total} in total`, text: 'MCP tool poisoning, hidden characters and tool shadowing; payments and deletions with no limit or approval; personal data sent to models; retrieval with no per-customer filter; AI agents in CI; and checks for 11 frameworks including LangGraph, LlamaIndex, the Vercel AI SDK, Semantic Kernel, smolagents and Google ADK.', href: '/checks', cta: 'Browse the check library' },
      { title: 'A help page for every check', text: 'What each check finds, why it matters, what an attacker could do, and how to fix it — linked from every finding in your reports.', href: '/checks', cta: 'Open the check library' },
      { title: 'State of MCP Security report', text: `What ${mcpSafety.servers.length} popular MCP servers can actually do on your computer, and how to use them safely.`, href: '/state-of-mcp-security', cta: 'Read the report' },
      { title: 'MCP security directory', text: `"Is it safe?" pages for ${mcpSafety.servers.length} MCP servers, with category comparisons and a pinned install snippet.`, href: '/mcp', cta: 'Find a server' },
    ],
  },
  {
    title: 'Check every change',
    intro: 'Security checks where code is written and reviewed.',
    items: [
      { title: 'Pull request checks', text: 'GitHub App, GitLab and Bitbucket: a pass/fail check and one updating comment on every PR that touches agent code. Pro adds one-click fixes.', href: '/developers#github-app', cta: 'Set up PR checks' },
      { title: 'VS Code and your AI assistant', text: 'Risky lines underlined as you type, and an MCP server so Claude Code, Cursor and Copilot can scan your agents for you.', href: '/developers#mcp', cta: 'Install in your editor' },
      { title: 'CLI and GitHub Action v2', text: 'Run the same checks locally and in CI, with each finding listed in the PR comment.', href: '/developers#cli', cta: 'Use the CLI' },
    ],
  },
  {
    title: 'Protect what runs',
    intro: 'Controls for agents in production.',
    items: [
      { title: 'Guard for Claude Code and Cursor', text: 'One command, npx agentverify@latest protect, checks every command, file read, edit and MCP call your AI coding agent makes. It blocks reading .env files and keys, sending secrets out, deleting whole folders and force-pushing to main, and asks before installs and deploys.', href: '/docs#coding-agents', cta: 'Protect your coding agent' },
      { title: 'Company rules and approvals from your phone', text: 'Set the rules once for the whole team. When an agent needs a person and nobody is at the screen, it pauses until someone taps Approve or Deny on the dashboard. Team owners see every member’s activity live.', href: '/docs#coding-agents', cta: 'Set up company rules' },
      { title: 'Verified agent profiles', text: 'A public, signed page and live badge per agent with its scan, injection-test results and runtime protection, so customers can check it themselves.', href: '/docs#agent-profiles', cta: 'Create a profile' },
      { title: 'Agent Guard', text: 'Runtime rules for JavaScript/TypeScript agents: allow and deny lists, human approval for risky tools, allowed domains, rate limits, and blocking keys from leaving.', href: '/developers#guard', cta: 'Add Agent Guard' },
      { title: 'Prompt-injection tests', text: 'Free: one run a day from the dashboard (Pro: five a day). 21 known attacks, mapped to the OWASP Top 10 for LLM apps, sent to your own agent. With Agent Guard it also checks what the agent actually tried to do. Weekly re-tests alert you when an attack starts getting through.', href: '/developers', cta: 'Learn more' },
      { title: 'Compliance evidence pack (Pro)', text: 'EU AI Act and ISO/IEC 42001 mappings plus a one-click .zip of evidence for auditors.', href: '/docs#compliance', cta: 'See compliance' },
    ],
  },
  {
    title: 'Easier for teams',
    intro: 'Simpler to start, share and run across a team.',
    items: [
      { title: 'Team plan', text: 'Per-seat checkout, every Pro feature, and teammates managed from Billing.', href: '/pricing', cta: 'See plans' },
      { title: 'Ask anything (Ctrl+K)', text: 'One box on every page to find answers, docs, checks, MCP servers and your own findings.', href: '/docs', cta: 'Try it: press Ctrl+K' },
      { title: 'Slack, alerts and a weekly email', text: 'Scan from Slack, get alerts only for new risks, and a short Monday summary.', href: '/developers', cta: 'Connect Slack' },
      { title: 'New look, Trust Center and Status', text: 'A cleaner interface, plus clear answers on what we store and live system status.', href: '/trust', cta: 'Visit the Trust Center' },
    ],
  },
]

export default function WhatsNewPage() {
  const card = { backgroundColor: 'var(--card)', border: '1px solid var(--border)' }
  return (
    <main style={{ backgroundColor: 'var(--bg)' }} className="min-h-screen px-4 py-12 md:px-6 md:py-16">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--accent-purple-text)]">Agent Verify {APP_VERSION_SHORT.slice(1)}</p>
        <h1 style={{ color: 'var(--text-primary)' }} className="mt-2 text-3xl font-semibold tracking-tight md:text-5xl">What&apos;s new in {APP_VERSION_SHORT.slice(1)}</h1>
        <p style={{ color: 'var(--text-secondary)' }} className="mt-4 max-w-3xl text-lg leading-8">
          Agent Verify now checks AI agents everywhere they are built and run — in your editor, on every pull request, and in production — with {checkLibrary.total} tested checks.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/#public-scan" className="rounded-md bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6D28D9]">Scan an agent free</Link>
          <Link href="/signup" style={{ border: '1px solid var(--border-light)', color: 'var(--text-primary)' }} className="rounded-md px-4 py-2 text-sm font-semibold">Create free account</Link>
        </div>

        {GROUPS.map(group => (
          <section key={group.title} className="mt-14">
            <h2 style={{ color: 'var(--text-primary)' }} className="text-2xl font-semibold tracking-tight">{group.title}</h2>
            <p style={{ color: 'var(--text-muted)' }} className="mt-1 text-sm">{group.intro}</p>
            <ul className="mt-5 grid gap-4 md:grid-cols-2">
              {group.items.map(item => (
                <li key={item.title} style={card} className="flex flex-col rounded-xl p-5">
                  <p style={{ color: 'var(--text-primary)' }} className="flex flex-wrap items-center gap-2 font-semibold">
                    {item.title}
                    {item.badge && <span className="rounded-full bg-[#7C3AED]/10 px-2 py-0.5 text-[11px] font-semibold text-[color:var(--accent-purple-text)]">{item.badge}</span>}
                  </p>
                  <p style={{ color: 'var(--text-secondary)' }} className="mt-2 flex-1 text-sm leading-6">{item.text}</p>
                  <Link href={item.href} className="mt-4 text-sm font-semibold text-[color:var(--accent-purple-text)] hover:underline">{item.cta} →</Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <p style={{ color: 'var(--text-muted)' }} className="mt-14 text-sm">
          Every change, with details: <a href="https://github.com/AI-Blockchain-Ventures/agentverify/blob/main/CHANGELOG.md" target="_blank" rel="noopener noreferrer" className="font-semibold text-[color:var(--accent-purple-text)]">full changelog on GitHub</a>.
        </p>
      </div>
    </main>
  )
}
