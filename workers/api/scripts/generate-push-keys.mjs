// Makes the key pair phone notifications are signed with.
//   node scripts/generate-push-keys.mjs           writes a DEV-ONLY pair to .dev.vars (never shown, never committed)
//   node scripts/generate-push-keys.mjs --live    puts the live private key straight into Cloudflare (`wrangler secret put`)
//                                                 and the public key into wrangler.toml. The private key is never printed.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const here = p => new URL(`../${p}`, import.meta.url)
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const pub = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url')
const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey)
if (process.argv.includes('--live')) {
  const toml = readFileSync(here('wrangler.toml'), 'utf8')
  if (/^VAPID_PUBLIC_KEY = "[^"]+"/m.test(toml)) { console.log('Already set up. A new key would disconnect every phone, so nothing was changed.'); process.exit(0) }
  const r = spawnSync('npx wrangler secret put VAPID_PRIVATE_KEY --config wrangler.toml', { cwd: here('.'), shell: true, input: d + '\n', stdio: ['pipe', 'inherit', 'inherit'] })
  if (r.status !== 0) { console.error('Cloudflare did not save the key, so nothing was changed.'); process.exit(1) }
  writeFileSync(here('wrangler.toml'), toml.replace(/^VAPID_PUBLIC_KEY = ""/m, `VAPID_PUBLIC_KEY = "${pub}"`))
  console.log('Done. The private key is in Cloudflare and the public key is in wrangler.toml. Deploy the Worker next.')
} else {
  const file = here('.dev.vars'), now = existsSync(file) ? readFileSync(file, 'utf8') : ''
  if (now.includes('VAPID_PRIVATE_KEY')) { console.log('Local notification key already there.'); process.exit(0) }
  appendFileSync(file, `${now && !now.endsWith('\n') ? '\n' : ''}VAPID_PUBLIC_KEY=${pub}\nVAPID_PRIVATE_KEY=${d}\n`)
  console.log('Made a DEV-ONLY notification key in .dev.vars.')
}
