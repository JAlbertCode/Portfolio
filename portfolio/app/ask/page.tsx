import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import AskChat from '@/components/AskChat'
import { DAILY_LIMIT, MAX_QUESTION, askNotes, askReady } from '@/lib/ask'

export const metadata: Metadata = {
  title: 'Ask my AI',
  description: 'Ask an AI that answers for Jay Albert from notes Jay approved.',
}

export default function AskPage() {
  if (!askReady()) notFound()

  return (
    <div className="mx-auto max-w-6xl px-6 pb-28 pt-10 sm:pt-16">
      <div className="max-w-[46rem]">
        <h1 className="font-display text-3xl tracking-tight text-text sm:text-4xl">Ask my AI</h1>
        <p className="mt-4 max-w-[62ch] text-[0.97rem] leading-relaxed text-muted">
          It answers for me from notes I wrote or approved, and it tells you when it doesn&rsquo;t
          know. If you need me, book a call.
        </p>
        {/* The browser gets titles and links. The note text stays on the server. */}
        <AskChat
          sources={askNotes().map(({ id, title, source }) => ({ id, title, source }))}
          maxLength={MAX_QUESTION}
        />
        <p className="mt-4 max-w-[62ch] text-[0.8125rem] leading-relaxed text-faint">
          This is an AI, not Jay. It can&rsquo;t agree to work, prices or dates. You get{' '}
          {DAILY_LIMIT} questions a day. Questions are answered by Claude, and this site
          doesn&rsquo;t save them.
        </p>
      </div>
    </div>
  )
}
