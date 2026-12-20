'use client'

import { useEffect, useRef, useState } from 'react'

export interface Round {
  /** What both readings say. */
  text: string
  /** Served paths of the two readings, in the order they are offered. */
  a: string
  b: string
  /** Which of the two is the real recording. */
  real: 'a' | 'b'
}

type Side = 'a' | 'b'

/**
 * A blind test: two readings of the same sentence, one real, one cloned. The
 * visitor picks the real one, sees the answer, and gets a score at the end.
 *
 * Audio is fetched only when a button is pressed (preload="none"), so the page
 * costs nothing for anyone who scrolls past. Only one reading plays at a time.
 */
export default function RealOrClone({
  rounds,
  sources = [],
}: {
  rounds: Round[]
  sources?: { label: string; href: string }[]
}) {
  const [index, setIndex] = useState(0)
  const [picks, setPicks] = useState<(Side | null)[]>(() => rounds.map(() => null))
  const [playing, setPlaying] = useState<Side | null>(null)
  const [progress, setProgress] = useState({ a: 0, b: 0 })
  const audio = { a: useRef<HTMLAudioElement>(null), b: useRef<HTMLAudioElement>(null) }

  const done = index >= rounds.length
  const round = rounds[Math.min(index, rounds.length - 1)]
  const pick = picks[index] ?? null
  const score = picks.filter((p, i) => p && p === rounds[i].real).length

  function stop() {
    for (const s of ['a', 'b'] as const) {
      const el = audio[s].current
      if (el && !el.paused) el.pause()
    }
    setPlaying(null)
  }

  function toggle(side: Side) {
    const el = audio[side].current
    if (!el) return
    if (playing === side) return stop()
    stop()
    if (el.ended) el.currentTime = 0
    el.play().then(() => setPlaying(side)).catch(() => setPlaying(null))
  }

  function choose(side: Side) {
    stop()
    setPicks((p) => p.map((x, i) => (i === index ? side : x)))
  }

  function next() {
    stop()
    setProgress({ a: 0, b: 0 })
    setIndex((i) => i + 1)
  }

  function restart() {
    stop()
    setProgress({ a: 0, b: 0 })
    setPicks(rounds.map(() => null))
    setIndex(0)
  }

  // Stop whatever is playing when the round changes or the block unmounts.
  useEffect(() => stop, [index]) // eslint-disable-line react-hooks/exhaustive-deps

  const verdict =
    score <= 2
      ? 'The clone fooled you more often than not.'
      : score === 3
        ? 'Barely better than a coin flip.'
        : score === 4
          ? 'Good ears. One got past you.'
          : 'Perfect score. I have work to do.'

  return (
    <section className="mt-12 rounded-lg border border-line bg-surface p-5 sm:p-7" aria-labelledby="roc-heading">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="roc-heading" className="font-display text-2xl text-text">
          Real or clone?
        </h2>
        <span className="label tabular-nums">
          {done ? `${score} / ${rounds.length}` : `Round ${index + 1} of ${rounds.length}`}
        </span>
      </div>

      {done ? (
        <div className="mt-5">
          <p className="text-lg text-text">
            You picked the real me {score} of {rounds.length} times.
          </p>
          <p className="mt-2 text-base text-muted">
            {verdict} Guessing at random gets {rounds.length / 2} on average.
          </p>
          <button type="button" onClick={restart} className="cta-ghost mt-6">
            Play again
          </button>
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">
            Both readings say the same words. One is me, live on a stream. The other is the clone. Which is me?
          </p>
          <blockquote className="mt-5 border-l-2 border-accent pl-4 text-base leading-relaxed text-text">
            “{round.text}”
          </blockquote>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {(['a', 'b'] as const).map((side) => {
              const isReal = round.real === side
              const revealed = pick !== null
              return (
                <div
                  key={side}
                  className={`rounded-md border p-3 transition-colors ${
                    revealed ? (isReal ? 'border-accent' : 'border-line') : 'border-line-strong'
                  }`}
                >
                  <audio
                    ref={audio[side]}
                    src={round[side]}
                    preload="none"
                    onEnded={() => setPlaying(null)}
                    onTimeUpdate={(e) => {
                      const el = e.currentTarget
                      if (el.duration) setProgress((p) => ({ ...p, [side]: el.currentTime / el.duration }))
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => toggle(side)}
                    aria-label={`${playing === side ? 'Pause' : 'Play'} reading ${side.toUpperCase()}`}
                    className="flex w-full items-center gap-3 text-left"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-contrast">
                      {playing === side ? (
                        <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                          <rect x="6" y="5" width="4" height="14" rx="1" />
                          <rect x="14" y="5" width="4" height="14" rx="1" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" className="ml-0.5 size-4" fill="currentColor" aria-hidden="true">
                          <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5Z" />
                        </svg>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between font-mono text-sm text-text">
                        Reading {side.toUpperCase()}
                        {revealed ? (
                          <span className={isReal ? 'text-accent' : 'text-faint'}>{isReal ? 'Real me' : 'Clone'}</span>
                        ) : null}
                      </span>
                      <span className="mt-2 block h-1 overflow-hidden rounded-full bg-line">
                        <span
                          className="block h-full bg-accent transition-[width] duration-200"
                          style={{ width: `${progress[side] * 100}%` }}
                        />
                      </span>
                    </span>
                  </button>
                </div>
              )
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {pick === null ? (
              (['a', 'b'] as const).map((side) => (
                <button key={side} type="button" onClick={() => choose(side)} className="cta-ghost">
                  {side.toUpperCase()} is me
                </button>
              ))
            ) : (
              <>
                <p className={`text-base ${pick === round.real ? 'text-accent' : 'text-text'}`}>
                  {pick === round.real ? 'Right, that one was me.' : 'Nope, you picked the clone.'}
                </p>
                <button type="button" onClick={next} className="cta-ghost ml-auto">
                  {index + 1 < rounds.length ? 'Next sentence' : 'See your score'}
                </button>
              </>
            )}
          </div>
        </>
      )}

      {sources.length ? (
        <p className="mt-6 text-xs text-faint">
          Real readings from{' '}
          {sources.map((s, i) => (
            <span key={s.href}>
              {i ? (i === sources.length - 1 ? ' and ' : ', ') : null}
              <a href={s.href} className="underline decoration-line-strong underline-offset-2 hover:text-accent">
                {s.label}
              </a>
            </span>
          ))}
          . The clone plays in the same room: that stream&apos;s own background noise, a matching echo, and the same audio
          compression. Both are set to the same loudness; mine is otherwise unchanged.
        </p>
      ) : null}
    </section>
  )
}
