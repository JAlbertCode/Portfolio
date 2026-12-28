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

export default function CountTwoWays() {
  const [once, setOnce] = useState(false)
  const { bars, left } = views[once ? 1 : 0]

  return (
    <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[1.35fr_1fr]">
      <div className="min-w-0">
        <h2 className="font-display text-xl text-text sm:text-2xl">The task you start with</h2>
        <p className="mt-3 max-w-prose leading-relaxed text-muted">
          24 messages to a made-up lamp shop. The question: what was the biggest problem in the week
          of January 4?
        </p>
        <ol
          tabIndex={0}
          aria-label="Customer messages"
          className="mt-5 h-96 overflow-y-auto border-t border-line-strong text-sm lg:h-[34rem]"
        >
          {messages.map((m, i) => (
            <li key={i} className="border-b border-line py-2.5 pr-3 sm:grid sm:grid-cols-[8.5rem_1fr] sm:gap-3">
              <span className="block text-muted">
                Jan {m.day}, {m.from}
              </span>
              <span>
                <span className={left[i] ? 'text-muted line-through' : 'text-text'}>{m.text}</span>
                {left[i] ? <span className="block text-accent">{left[i]}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="min-w-0">
        <h2 className="font-display text-xl text-text sm:text-2xl">Two ways to count</h2>
        <div className="mt-5 grid gap-2">
          {['Count every message', 'Count each customer’s problem once'].map((label, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={once === (i === 1)}
              onClick={() => setOnce(i === 1)}
              className="min-h-12 cursor-pointer rounded-md border border-line-strong px-4 py-2 text-left font-medium text-text aria-pressed:border-text aria-pressed:bg-text aria-pressed:text-bg"
            >
              {label}
            </button>
          ))}
        </div>
        <ul className="mt-6 space-y-3">
          {bars.map(({ p, n }, i) => (
            <li key={p}>
              <span className={`flex justify-between ${i ? 'text-muted' : 'font-medium text-text'}`}>
                <span>{problems[p]}</span>
                <span>{n}</span>
              </span>
              <span
                className={`mt-1 block h-3.5 transition-[width] duration-300 ${i ? 'bg-faint' : 'bg-accent'}`}
                style={{ width: `${(n / widest) * 100}%` }}
              />
            </li>
          ))}
        </ul>
        <p aria-live="polite" className="mt-6 min-h-32 leading-relaxed text-text">
          {once
            ? 'Damaged lamps are the biggest problem, with 5 customers. Late delivery drops to 3, because two customers wrote more than once and one message came from the week before.'
            : 'Late delivery looks like the biggest problem, with 7 messages. Four of those shouldn’t be counted.'}
        </p>
      </div>
    </div>
  )
}
