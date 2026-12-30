'use client'

import { Fragment, useState } from 'react'
import { copyToClipboard } from '@/lib/clipboard'
import { AI_SENTENCE } from '@/lib/aiSetup'
import './tell.css'

/** The sentence a person gives their AI, which then sets everything up. */
export function TellYourAI({ note }: { note?: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'manual'>('idle')
  return (
    <div className="tell">
      <p id="tell-text">{AI_SENTENCE.split('/').map((s, i) => <Fragment key={i}>{i > 0 && <>/<wbr /></>}{s}</Fragment>)}</p>
      <button type="button" aria-describedby="tell-text" onClick={async () => { setState(await copyToClipboard(AI_SENTENCE) ? 'ok' : 'manual'); setTimeout(() => setState('idle'), 2500) }}>{state === 'ok' ? 'Copied' : state === 'manual' ? 'Select and copy it' : 'Copy'}</button>
      <span className="sr-only" role="status">{state === 'ok' ? 'Copied' : ''}</span>
      {note && <small>{note}</small>}
    </div>
  )
}
