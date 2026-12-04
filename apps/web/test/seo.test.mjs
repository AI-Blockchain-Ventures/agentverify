// Search basics (2026-12): titles and descriptions fit what Google shows, structured data is valid,
// and the Claude Code & Cursor guard page is findable. Unit checks always run; the built-site checks
// run when a static export exists (apps/web/out).
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { transformSync } from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const source = readFileSync(path.join(__dirname, '..', 'src', 'lib', 'seo.ts'), 'utf8').replace(/^import type .*$/m, '')
const { code } = transformSync(source, { loader: 'ts', format: 'esm', target: 'node20' })
const seo = await import('data:text/javascript;base64,' + Buffer.from(code, 'utf8').toString('base64'))

// --- fitTitle ---
assert.equal(seo.fitTitle('Pricing'), 'Pricing — Agent Verify')
assert.equal(seo.fitTitle('Credential or secret placed in the system prompt (AV-DATA-002)'), 'Credential or secret placed in the system prompt', 'the check code goes first, then the brand ending')
assert.equal(seo.fitTitle('Is @modelcontextprotocol/server-github safe? MCP security check'), 'Is @modelcontextprotocol/server-github safe?', 'MCP pages keep the question')
const long = seo.fitTitle('Data exfiltration path: private data + untrusted input + outbound channel (AV-DATA-003)')
assert.equal(long, 'Data exfiltration path — Agent Verify', 'a long "Main idea: details" title keeps the main idea')
const cutTitle = seo.fitTitle('An extremely long title with no colon and no question that keeps going past the limit + more words')
assert.ok(cutTitle.length <= 60 && !/[\s+&,;:—-]$/.test(cutTitle), `cut at a word, never ending on a symbol: "${cutTitle}"`)
for (const t of ['A', 'x'.repeat(200), 'Is ' + 'y'.repeat(100) + ' safe?']) assert.ok(seo.fitTitle(t).length <= 60, 'never longer than 60')

// --- fitDescription ---
assert.equal(seo.fitDescription('Short and fine.'), 'Short and fine.')
const sentences = seo.fitDescription('First sentence is here and is fairly long to count. Second sentence also adds a good amount of words here. Third sentence would push it well past the limit of what Google shows.')
assert.ok(sentences.length <= 155 && sentences.endsWith('.'), `whole sentences when they fit: "${sentences}"`)
const words = seo.fitDescription('word '.repeat(80))
assert.ok(words.length <= 155 && words.endsWith('…'), 'otherwise cut at a word with …')

// --- JSON-LD can't break out of its <script> ---
assert.ok(!seo.jsonLd({ a: '</script><script>alert(1)</script>' }).includes('</script>'))

// --- the built site ---
const out = path.join(__dirname, '..', 'out', 'agentverify')
if (!existsSync(out)) {
  console.log('seo.test.mjs: unit checks passed (no static export found, built-site checks skipped)')
} else {
  const pages = []
  const walk = dir => { for (const f of readdirSync(dir)) { const p = path.join(dir, f); if (statSync(p).isDirectory()) { if (f !== '_next') walk(p) } else if (f.endsWith('.html')) pages.push(p) } }
  walk(out)
  const problems = []
  let checked = 0
  for (const file of pages) {
    const html = readFileSync(file, 'utf8')
    const rel = '/' + path.relative(out, file).replace(/\\/g, '/').replace(/index\.html$/, '')
    const noindex = /<meta name="robots" content="noindex/.test(html)
    for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { JSON.parse(m[1]) } catch { problems.push(`${rel}: structured data is not valid JSON`) }
    }
    if (noindex || /^\/(404|dashboard|admin|report\/$|agent\/|login|signup|verify)/.test(rel)) continue
    checked++
    const title = (html.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? ''
    const desc = (html.match(/<meta name="description" content="([^"]*)"/) ?? [])[1] ?? ''
    const decode = s => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    if (!title) problems.push(`${rel}: no title`)
    else if (decode(title).length > 60) problems.push(`${rel}: title ${decode(title).length} chars`)
    if (!desc) problems.push(`${rel}: no description`)
    else if (decode(desc).length > 160) problems.push(`${rel}: description ${decode(desc).length} chars`)
  }
  assert.ok(checked > 700, `checked ${checked} public pages`)
  assert.deepEqual(problems.slice(0, 15), [], `${problems.length} search problems`)

  const types = rel => [...readFileSync(path.join(out, rel), 'utf8').matchAll(/"@type":"([A-Za-z]+)"/g)].map(m => m[1])
  for (const [rel, want] of [['index.html', ['WebSite', 'SoftwareApplication', 'Organization']], ['pricing/index.html', ['SoftwareApplication', 'Offer']], ['claude-code-cursor-guard/index.html', ['SoftwareApplication', 'HowTo', 'FAQPage', 'BreadcrumbList']], ['mcp/modelcontextprotocol-server-github/index.html', ['TechArticle', 'BreadcrumbList']], ['checks/av-mcp-002/index.html', ['TechArticle', 'BreadcrumbList']]]) {
    const have = types(rel)
    for (const t of want) assert.ok(have.includes(t), `${rel} has ${t} structured data`)
  }
  const pricing = readFileSync(path.join(out, 'pricing/index.html'), 'utf8')
  assert.match(pricing, /"price":"19\.99"/, 'the Pro price in structured data matches the price list')
  assert.match(pricing, /"price":"0\.00"/)

  const sitemap = readFileSync(path.join(out, 'sitemap.xml'), 'utf8')
  assert.match(sitemap, /claude-code-cursor-guard\//, 'the guard page is in the sitemap')
  const home = readFileSync(path.join(out, 'index.html'), 'utf8')
  assert.match(home, /href="\/agentverify\/claude-code-cursor-guard\/?"/, 'the home page links to the guard page')
  console.log(`seo.test.mjs: ${checked} public pages fit Google's title and description lengths; structured data valid; guard page linked and in the sitemap`)
}
