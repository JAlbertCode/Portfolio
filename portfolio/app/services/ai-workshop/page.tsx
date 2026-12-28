import type { Metadata } from 'next'
import Link from 'next/link'
import CountTwoWays from '@/components/CountTwoWays'
import { site } from '@/lib/site'
import { workshop } from '@/lib/workshop'

export const metadata: Metadata = {
  title: 'AI agents workshop for teams',
  description: workshop.pitch,
}

function BookButton() {
  return (
    <Link href={site.booking} target="_blank" rel="noopener noreferrer" className="cta-ghost">
      Book a 15 minute call
    </Link>
  )
}

const heading = 'font-display text-xl text-text sm:text-2xl'

export default function WorkshopPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 pb-28">
      <header className="grid items-end gap-x-12 gap-y-6 pb-10 pt-14 sm:pt-20 lg:grid-cols-[1.35fr_1fr]">
        <h1 className="text-balance font-display text-4xl leading-[1.05] tracking-tight text-text sm:text-5xl">
          {workshop.title}
        </h1>
        <div>
          <p className="mb-5 text-lg leading-relaxed text-muted">{workshop.pitch}</p>
          <BookButton />
        </div>
      </header>

      <section className="rounded-lg border border-line bg-surface p-5 sm:p-8">
        <CountTwoWays />
      </section>

      <section className="pt-16">
        <h2 className={heading}>What happens in the two hours</h2>
        <ol className="mt-6">
          {workshop.plan.map((step) => (
            <li
              key={step.title}
              className="grid grid-cols-[4.5rem_1fr] gap-4 border-t border-line py-4 sm:grid-cols-[7rem_1fr]"
            >
              <span className="font-display text-lg text-text">{step.time}</span>
              <div>
                <h3 className="font-medium text-text">{step.title}</h3>
                <p className="mt-1 max-w-prose leading-relaxed text-muted">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-x-12 gap-y-10 pt-16 lg:grid-cols-2">
        {[
          { title: 'What your team keeps', items: workshop.keeps },
          { title: 'What I need from you', items: workshop.needs },
        ].map((list) => (
          <section key={list.title}>
            <h2 className={heading}>{list.title}</h2>
            <ul className="mt-5 list-disc space-y-2.5 pl-5 leading-relaxed text-muted">
              {list.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="mt-16 grid items-end gap-x-12 gap-y-8 border-t border-line pt-10 lg:grid-cols-2">
        <div>
          <h2 className="text-muted">For the first three teams</h2>
          <p className="font-display text-6xl leading-tight text-text sm:text-7xl">{workshop.price}</p>
          <p className="mt-2 text-muted">
            One session, up to 20 people. After that it’s {workshop.laterPrice}.
          </p>
        </div>
        <div>
          <p className="mb-5 leading-relaxed text-muted">
            On the call we check whether your team’s work suits this. If it doesn’t, I’ll tell you.
          </p>
          <BookButton />
        </div>
      </section>
    </div>
  )
}
