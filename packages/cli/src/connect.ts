/**
 * Picking up the key after the person pressed Connect. The person's browser encrypts it for this computer alone
 * (P-256 + AES-GCM), so it never passes through our server, the AI's chat or the screen in readable form.
 */
import { readFileSync, rmSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'
import { webcrypto } from 'crypto'
import { saveApiKey, savedApiKey } from './credentials'

const { subtle } = webcrypto
export interface Pending { secret: string; code: string; url: string; expiresAt: string; privateKey: JsonWebKey }
interface Sealed { key: string; iv: string; data: string }
export const b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as Uint8Array).toString('base64url')
export const EC = { name: 'ECDH', namedCurve: 'P-256' } as const
const CONTEXT = 'agentverify-connect-v1'
export const pendingPath = (home: string) => join(home, '.agentverify', 'connect.json')

/** Opens the key the person's browser locked for this computer. The code is part of the lock, so answers can't be mixed up. */
export async function openSealed(sealed: Sealed, privateKey: JsonWebKey, code: string): Promise<string> {
  const mine = await subtle.importKey('jwk', privateKey as never, EC, false, ['deriveBits'])
  const theirs = await subtle.importKey('raw', Buffer.from(sealed.key, 'base64url'), EC, false, [])
  const shared = await subtle.importKey('raw', await subtle.deriveBits({ name: 'ECDH', public: theirs }, mine, 256), 'HKDF', false, ['deriveKey'])
  const enc = new TextEncoder()
  const aes = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(code), info: enc.encode(CONTEXT) }, shared, { name: 'AES-GCM', length: 256 }, false, ['decrypt'])
  return new TextDecoder().decode(await subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(sealed.iv, 'base64url'), additionalData: enc.encode(code) }, aes, Buffer.from(sealed.data, 'base64url')))
}

export const base = (env: NodeJS.ProcessEnv) => (env.AGENTVERIFY_API_URL ?? 'https://agentverify-api.agentverify.workers.dev').replace(/\/v1\/scan$/, '')

export type PickUp = 'none' | 'pending' | 'approved' | 'denied' | 'expired' | 'broken' | 'offline'
/** Asks once whether the person has answered, and saves the key if they pressed Connect. */
export async function pickUp(home: string, env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch, timeoutMs = 10_000): Promise<PickUp> {
  let p: Pending
  try { p = JSON.parse(readFileSync(pendingPath(home), 'utf8')) } catch { return 'none' }
  const done = <T>(r: T): T => { rmSync(pendingPath(home), { force: true }); return r }
  let body: { status?: string; sealed?: Sealed }
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetchImpl(`${base(env)}/v1/connect/pickup`, { method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret: p.secret }) })
    if (!res.ok) return 'offline'
    body = await res.json() as typeof body
  } catch { return 'offline' } finally { clearTimeout(t) }
  if (body.status === 'denied' || body.status === 'expired') return done(body.status)
  if (body.status !== 'approved' || !body.sealed) return 'pending'
  let key = ''
  try { key = await openSealed(body.sealed, p.privateKey, p.code) } catch { /* not locked for this computer */ }
  if (!/^av_[A-Za-z0-9_-]{8,80}$/.test(key)) return done('broken')
  saveApiKey(key, home)
  return done('approved')
}

/** Called by the guard before each check, so pressing Connect is enough even if the AI never comes back to finish. */
export async function finishConnecting(home: string = homedir()): Promise<void> {
  if (process.env.AGENTVERIFY_API_KEY !== undefined || savedApiKey(home)) return
  await pickUp(home, process.env, fetch, 2000)
}
