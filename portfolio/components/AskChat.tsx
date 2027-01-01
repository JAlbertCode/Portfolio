'use client'

import { useRef, useState } from 'react'
import { site } from '@/lib/site'

interface Source {
  id: string
  title: string
  source: string
}
interface Turn {
  question: string
  answer: string
  /** Only finished answers are sent back as context. */
  done: boolean
}

const STARTERS = [
  'Which model should I use to clone my voice?',
  'How do I trust a game that AI built?',
  'What can I hire Jay for?',
  'How do I get my notes ready for AI?',
]

// Every answer ends with the ids of the notes behind it. They become links.
const TAG = /\s*\[\[notes:\s*([^\]]*)\]\]\s*$/i
const visible = (text: string) => text.replace(TAG, '').replace(/\s*\[\[?[^\]]*\]?$/, '')

function usedSources(text: string, sources: Source[]): Source[] {
  const ids = text.match(TAG)?.[1].split(',').map((id) => id.trim()) ?? []
  const used = sources.filter((s) => ids.includes(s.id))
  return used.filter((s, i) => used.findIndex((o) => o.source === s.source) === i)
}

export default function AskChat({ sources, maxLength }: { sources: Source[]; maxLength: number }) {
  const [turns, setTurns] = useState<Turn[]>([])
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const request = useRef<AbortController | null>(null)
  const box = useRef<HTMLTextAreaElement>(null)

  async function ask(raw: string, typed: boolean) {
    const q = raw.trim()
    if (request.current) {
      setMessage('Still answering the last one. Press Stop to cut it short.')
      return
    }
    if (!q) {
      setMessage('Type a question first.')
      box.current?.focus()
      return
    }

    const controller = new AbortController()
    request.current = controller
    const at = turns.length
    const update = (answer: string, done = false) =>
      setTurns((all) => all.map((t, i) => (i === at ? { ...t, answer, done } : t)))

    setMessage('')
    setBusy(true)
    setTurns((all) => [...all, { question: q, answer: '', done: false }])
    if (typed) setQuestion('')

    let text = ''
    try {
      const response = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          turns: [
            ...turns
              .filter((t) => t.done)
              .slice(-5)
              .flatMap((t) => [
                { role: 'user', content: t.question },
                { role: 'assistant', content: t.answer.slice(0, 6000) },
              ]),
            { role: 'user', content: q },
          ],
        }),
      })
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => null)
        update(body?.error ?? "That didn't work. Try again.")
        return
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        text += value
        update(text)
      }
      update(text, true)
    } catch {
      const why = controller.signal.aborted ? 'Stopped.' : 'The connection dropped. Try again.'
      update(text ? `${visible(text)}\n\n(${why})` : why)
    } finally {
      request.current = null
      setBusy(false)
    }
  }

  return (
    <>
      <div className="mt-8 flex flex-col gap-8" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className="results border-t border-line pt-4">
            <h2 className="break-words font-display text-lg text-text">{t.question}</h2>
            <p className="mt-3 whitespace-pre-wrap break-words leading-relaxed text-muted">
              {visible(t.answer) || 'Thinking...'}
            </p>
            {t.done ? (
              <div className="mt-3 flex flex-wrap gap-x-5 text-[0.8125rem]">
                {usedSources(t.answer, sources).map((s) => (
                  <a
                    key={s.id}
                    href={s.source}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-1.5 text-accent underline underline-offset-3 hover:text-accent-hover"
                  >
                    {s.title}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <form
        className="mt-8"
        onSubmit={(e) => {
          e.preventDefault()
          ask(question, true)
        }}
      >
        <label htmlFor="question" className="label">
          Your question
        </label>
        <textarea
          id="question"
          ref={box}
          rows={3}
          maxLength={maxLength}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }
          }}
          placeholder="What did cloning your voice teach you?"
          className="mt-2 w-full resize-y rounded-[0.625rem] border border-line-strong bg-surface px-4 py-3 text-base text-text placeholder:text-faint"
        />
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="submit" className="cta">
            Ask
          </button>
          {busy ? (
            <button type="button" className="cta-ghost" onClick={() => request.current?.abort()}>
              Stop
            </button>
          ) : null}
          <a href={site.booking} target="_blank" rel="noopener noreferrer" className="cta-ghost">
            Book a 15 minute call
          </a>
        </div>
        <p role="status" className="mt-2 min-h-6 text-sm text-warn">
          {message}
        </p>
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        {STARTERS.map((s) => (
          <button key={s} type="button" className="chip min-h-11" onClick={() => ask(s, false)}>
            {s}
          </button>
        ))}
      </div>
    </>
  )
}
