'use client'

import { useState } from 'react'
import { messages, problems, type Problem } from '@/lib/workshop'

const WEEK_START = 4

/** Both counts come from the messages, so the bars can't drift from the list. */
function count(once: boolean) {
  const totals = new Map<Problem, number>()
  const seen = new Set<string>()
  const left: Record<number, string> = {}

  messages.forEach((m, i) => {
    if (once && m.day < WEEK_START) {
      left[i] = 'Sent before the week started'
      return
    }
    for (const p of m.problems) {
      const key = `${m.from}:${p}`
      if (once && seen.has(key)) {
        left[i] = 'Same customer, same problem'
        continue
      }
      seen.add(key)
      totals.set(p, (totals.get(p) ?? 0) + 1)
    }
  })

  const bars = (Object.keys(problems) as Problem[])
    .map((p) => ({ p, n: totals.get(p) ?? 0 }))
    .sort((a, b) => b.n - a.n)
  return { bars, left }
}

const views = [count(false), count(true)]
const widest = Math.max(...views.flatMap((v) => v.bars.map((b) => b.n)))

const LABELS = ['Count every message', 'Count each customer’s problem once']

/**
 * The practice task from the workshop, counted two ways. Framed like the
 * real-or-clone test, the other thing on the site that a visitor operates, and
 * the bars are the ones Speaking and About already use.
 */
export default function CountTwoWays() {
  const [view, setView] = useState(0)
  const { bars, left } = views[view]

  return (
    <section
      className="mt-12 rounded-lg border border-line bg-surface p-5 sm:p-7"
      aria-labelledby="task-heading"
    >
      <h2 id="task-heading" className="font-display text-2xl text-text">
        The task you start with
      </h2>
      <p className="mt-2 max-w-[62ch] text-base leading-relaxed text-muted">
        24 messages to a made-up lamp shop. What was the biggest problem in the week of January 4?
        Some customers wrote more than once, and one message came from the week before.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        {LABELS.map((label, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={view === i}
            onClick={() => setView(i)}
            className={`chip ${view === i ? 'chip-on' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>

      <ul className="mt-5 max-w-xl" aria-live="polite">
        {bars.map(({ p, n }, i) => (
          <li key={p} className="flex items-center gap-4 border-b border-line py-2">
            <span className={`w-36 shrink-0 text-sm sm:w-44 ${i ? 'text-muted' : 'text-text'}`}>
              {problems[p]}
            </span>
            <span aria-hidden="true" className="min-w-0 flex-1">
              <span
                className={`block h-1 rounded-full transition-[width] duration-200 ${i ? 'bg-line-strong' : 'bg-accent'}`}
                style={{ width: `${(n / widest) * 100}%` }}
              />
            </span>
            <span className="label ml-auto">{n}</span>
          </li>
        ))}
      </ul>

      <p className="label mt-8 mb-3">The messages</p>
      <ol
        tabIndex={0}
        aria-label="The messages"
        className="h-80 overflow-y-auto border-y border-line text-sm leading-relaxed"
      >
        {messages.map((m, i) => (
          <li
            key={i}
            className="border-b border-line py-2.5 pr-3 last:border-b-0 sm:grid sm:grid-cols-[10rem_1fr] sm:gap-4"
          >
            <span className="block text-muted">
              Jan {m.day}, {m.from}
            </span>
            <span>
              <span className={left[i] ? 'text-muted line-through' : 'text-text'}>{m.text}</span>
              {left[i] ? <span className="block text-muted">{left[i]}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
