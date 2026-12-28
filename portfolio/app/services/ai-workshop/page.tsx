import type { Metadata } from 'next'
import Link from 'next/link'
import CountTwoWays from '@/components/CountTwoWays'
import { site } from '@/lib/site'
import { workshop } from '@/lib/workshop'

export const metadata: Metadata = {
  title: 'AI agents workshop for teams',
  description: workshop.pitch,
}

/**
 * Laid out like a write-up: the same way back, heading, section spacing and
 * bullets. The plan uses the rows from Where on About.
 */
export default function WorkshopPage() {
  return (
    <article className="mx-auto max-w-6xl px-6 pb-28 pt-10 sm:pt-14">
      <Link href="/services" className="label inline-flex items-center gap-2 hover:text-accent">
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M13 8H3M7 4L3 8l4 4"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        All services
      </Link>

      <div className="mt-8 max-w-4xl">
        <header>
          <p className="label">Workshop</p>
          <h1 className="mt-3 text-balance font-display text-4xl leading-[1.05] tracking-tight text-text sm:text-5xl">
            {workshop.title}
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{workshop.pitch}</p>
          <p className="mt-4 text-lg text-text">
            {workshop.price} for each of the first three teams, then {workshop.laterPrice}.
          </p>
          <Link href={site.booking} target="_blank" rel="noopener noreferrer" className="cta mt-6">
            Book a 15 minute call
          </Link>
        </header>

        <CountTwoWays />

        <section className="mt-12">
          <h2 className="font-display text-2xl text-text">What happens in the two hours</h2>
          <ol className="mt-6">
            {workshop.plan.map((step) => (
              <li
                key={step.title}
                className="grid gap-1 border-t border-line py-5 sm:grid-cols-[9rem_1fr]"
              >
                <span className="label pt-1">{step.time}</span>
                <div>
                  <h3 className="font-display text-lg text-text">{step.title}</h3>
                  <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-muted">
                    {step.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {[
          { title: 'What your team keeps', items: workshop.keeps },
          { title: 'What I need from you', items: workshop.needs },
        ].map((list) => (
          <section key={list.title} className="mt-12">
            <h2 className="font-display text-2xl text-text">{list.title}</h2>
            <ul className="mt-4 max-w-2xl space-y-3">
              {list.items.map((item) => (
                <li key={item} className="flex gap-4">
                  <span
                    aria-hidden="true"
                    className="mt-2.5 size-1.5 shrink-0 rounded-full bg-accent"
                  />
                  <span className="text-base leading-relaxed text-muted">{item}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="mt-12">
          <h2 className="font-display text-2xl text-text">Start with a call</h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
            We check whether your team’s work suits this. If it doesn’t, I’ll tell you.
          </p>
          <Link href={site.booking} target="_blank" rel="noopener noreferrer" className="cta mt-6">
            Book a 15 minute call
          </Link>
        </section>
      </div>
    </article>
  )
}
