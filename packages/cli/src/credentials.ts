/**
 * The API key this computer uses. AGENTVERIFY_API_KEY wins (an empty value means "none"); otherwise the key saved by
 * `agentverify setup` in ~/.agentverify/credentials.json, readable only by this user.
 */
import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { dirname, join } from 'path'

export const credentialsPath = (home: string = homedir()) => join(home, '.agentverify', 'credentials.json')

export function savedApiKey(home?: string): string {
  try {
    const k = JSON.parse(readFileSync(credentialsPath(home), 'utf8'))?.apiKey
    return typeof k === 'string' ? k : ''
  } catch { return '' }
}

export const apiKey = (env: NodeJS.ProcessEnv = process.env): string => env.AGENTVERIFY_API_KEY ?? savedApiKey()

/** Writes a file only this user can read. */
export function writePrivate(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true })
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 })
  try { chmodSync(tmp, 0o600) } catch { /* Windows: the user's own folder is already private */ }
  renameSync(tmp, path)
}
export const saveApiKey = (key: string, home?: string) => writePrivate(credentialsPath(home), { apiKey: key, savedAt: new Date().toISOString() })
export const forgetApiKey = (home?: string) => rmSync(credentialsPath(home), { force: true })
