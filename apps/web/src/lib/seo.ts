import type { Metadata } from 'next'

export const SITE_ORIGIN = 'https://aimodularity.com'
export const SITE_URL = `${SITE_ORIGIN}/agentverify/`

/** 1200x630 social share card (public/og-image.png). */
export const OG_IMAGE = {
  url: `${SITE_URL}og-image.png`,
  width: 1200,
  height: 630,
  alt: 'Agent Verify — scan your AI agent for security risks before you deploy it',
}

/** Full URL for a page path such as '/pricing' (always with the ending slash the site uses). */
export function pageUrl(path: string): string {
  const clean = path.replace(/^\/+|\/+$/g, '')
  return clean ? `${SITE_URL}${clean}/` : SITE_URL
}

/** Google shows about 60 characters of a title and about 155 of a description before cutting them off. */
export const MAX_TITLE = 60
export const MAX_DESCRIPTION = 155
const BRAND_SUFFIX = ' — Agent Verify'

/** Cuts text at a word boundary so it fits `max` characters (no half words). */
function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max + 1)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : text.slice(0, max)).replace(/[\s,;:—+&/|(-]+$/, '')
}

/**
 * The full title Google will show, at most MAX_TITLE characters: "Title — Agent Verify" when it fits; otherwise
 * without the check code "(AV-…)", then without the brand ending, then only up to the first "?", then cut at a word.
 */
export function fitTitle(title: string): string {
  const withBrand = (t: string) => `${t}${BRAND_SUFFIX}`
  if (withBrand(title).length <= MAX_TITLE) return withBrand(title)
  const noCode = title.replace(/\s*\((AV|SECRET)[-_A-Z0-9]+\)\s*/g, ' ').trim()
  if (withBrand(noCode).length <= MAX_TITLE) return withBrand(noCode)
  if (noCode.length <= MAX_TITLE) return noCode
  const question = noCode.includes('?') ? noCode.slice(0, noCode.indexOf('?') + 1) : noCode
  if (question.length <= MAX_TITLE) return question
  // "Main idea: details" — the main idea alone reads better than a half-cut sentence.
  const beforeColon = question.split(':')[0].trim()
  if (question.includes(':') && beforeColon.length >= 15) return withBrand(beforeColon).length <= MAX_TITLE ? withBrand(beforeColon) : cutAtWord(beforeColon, MAX_TITLE)
  return cutAtWord(question, MAX_TITLE)
}

/** A description of at most MAX_DESCRIPTION characters: whole sentences when they fit, else cut at a word with "…". */
export function fitDescription(description: string): string {
  const clean = description.replace(/\s+/g, ' ').trim()
  if (clean.length <= MAX_DESCRIPTION) return clean
  const sentences = clean.match(/[^.!?]+[.!?]+(\s|$)/g) ?? []
  let out = ''
  for (const s of sentences) {
    if ((out + s).trim().length > MAX_DESCRIPTION) break
    out += s
  }
  if (out.trim().length >= 70) return out.trim()
  return `${cutAtWord(clean, MAX_DESCRIPTION - 1)}…`
}

/** Title, description, canonical URL, and share card for one public page. Titles and descriptions are fitted to what Google shows. */
export function pageMetadata(path: string, title: string, description: string, image?: string): Metadata {
  const url = pageUrl(path)
  const img = image ? { ...OG_IMAGE, url: `${SITE_URL}${image.replace(/^\//, '')}` } : OG_IMAGE
  const fullTitle = fitTitle(title)
  const desc = fitDescription(description)
  return {
    title: { absolute: fullTitle },
    description: desc,
    alternates: { canonical: url },
    openGraph: { title: fullTitle, description: desc, url, siteName: 'Agent Verify', type: 'website', locale: 'en_US', images: [img] },
    twitter: { card: 'summary_large_image', title: fullTitle, description: desc, images: [img.url] },
  }
}

/** schema.org JSON for a <script type="application/ld+json">, with "<" escaped so it can't end the script tag. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

/** The organization and product, for structured data. */
export const ORGANIZATION_LD = { '@type': 'Organization', name: 'AI Blockchain Ventures', url: SITE_ORIGIN, logo: `${SITE_URL}agentverify-icon.png` }
export const SOFTWARE_LD = {
  '@type': 'SoftwareApplication',
  name: 'Agent Verify',
  applicationCategory: 'SecurityApplication',
  operatingSystem: 'Windows, macOS, Linux, Web',
  url: SITE_URL,
  description: 'Security for AI agents: a guard for Claude Code, Cursor and Codex that blocks risky commands before they run, plus a scanner for agent code, tools and MCP configs.',
  publisher: ORGANIZATION_LD,
}

/** Breadcrumbs as schema.org BreadcrumbList: [['Check library', '/checks'], ['…', '/checks/x']]. */
export function breadcrumbLd(items: Array<[string, string]>) {
  return { '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: pageUrl(path) })) }
}

/** For signed-in or per-user pages that should not appear in search results. */
export function privatePageMetadata(title: string): Metadata {
  // A layout's title resets the root title template for pages under it, so set it again here.
  return {
    title: { default: title, template: '%s — Agent Verify' },
    robots: { index: false, follow: true },
    alternates: {},
  }
}
