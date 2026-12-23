import { ArrowRight, Compass, Eye, Handshake, Heart, Wrench } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { Closing, Frame, Reveal, Wrap } from './parts'

const BELIEFS = [
  {
    icon: Compass,
    title: 'One source of truth',
    text: 'An order, a table, a shift and a sale are all parts of the same evening. They belong in the same system, so nobody has to carry information between screens.',
  },
  {
    icon: Eye,
    title: 'Show people only their job',
    text: 'A cook does not need payroll and a host does not need stock counts. Software gets easier the moment it stops showing you things that are not yours.',
  },
  {
    icon: Wrench,
    title: 'Your restaurant, your rules',
    text: 'Taxes, pay periods, overtime, roles, menus and opening hours are different in every restaurant. So all of them are settings you control, not decisions we made for you.',
  },
  {
    icon: Handshake,
    title: 'No lock in by hardware',
    text: 'You should stay because the system is good, not because you bought a terminal that works with nothing else. Northline runs on the devices you already own.',
  },
  {
    icon: Heart,
    title: 'Honest about what is ready',
    text: 'When something is still on the way, we say so. You will always know what works today before you rely on it for a Saturday night.',
  },
]

const PROMISES = [
  { title: 'We start with your service', text: 'Before we show a single screen, we ask how your restaurant runs: how many seats, who does what, and where the evenings go wrong.' },
  { title: 'We set it up with you', text: 'Your menu, your floor, your roles. You see the system working with your own restaurant in it, not a sample.' },
  { title: 'We keep listening', text: 'Restaurants change, and their tools should too. Tell us what slows your team down and it goes on our list.' },
]

export default function About() {
  return (
    <>
      <section className="pt-8 pb-10 sm:pt-12 lg:pb-14">
        <Wrap>
          <div className="mx-auto max-w-[900px] text-center">
            <Reveal>
              <p className="eyebrow !text-[15px]">About us</p>
            </Reveal>
            <Reveal delay={80}>
              <h1 className="serif h-hero mx-auto mt-4 max-w-[14ch] !text-[clamp(2.3rem,5vw,3.75rem)]">
                The system every restaurant should already have.
              </h1>
            </Reveal>
            <Reveal delay={160}>
              <p className="lead mx-auto mt-5 max-w-[540px]">
                Northline POS exists for one reason: the people who run restaurants spend too much of their night holding five tools together. We think one
                well made system can give that time back.
              </p>
            </Reveal>
          </div>
        </Wrap>
      </section>

      <section className="py-14 lg:py-20">
        <Wrap className="grid items-center gap-14 lg:grid-cols-2 lg:gap-20">
          <Reveal>
            <p className="eyebrow mb-3">Why we started</p>
            <h2 className="serif h-section max-w-[16ch]">A restaurant is one living thing. Its software should act like it.</h2>
            <div className="mt-5 max-w-[500px] space-y-3.5 text-[15px] text-[var(--s-ink-2)]">
              <p>
                Walk into any busy dining room and you will find a till from one company, a booking tool from another, a kitchen printer, a schedule in a
                spreadsheet and a group chat doing the rest. Each one was a reasonable choice. Together they are a second job.
              </p>
              <p>
                So we set out to build a single system where the order a server takes is the ticket the kitchen cooks, the table the host sees, the sale the
                owner reads and the hours payroll counts. Sixteen screens, one shared picture of the night.
              </p>
              <p className="font-medium text-[var(--s-ink)]">We built it carefully, role by role, and we tested every flow the way a real shift would use it.</p>
            </div>
          </Reveal>
          <Reveal delay={120} className="panel rounded-2xl p-5 sm:p-9">
            <Frame src="payroll.webp" alt="The payroll screen where hours, tips and pay are worked out for each team member" />
          </Reveal>
        </Wrap>
      </section>

      <section className="panel py-14 lg:py-20">
        <Wrap>
          <Reveal>
            <p className="eyebrow mb-3">What we believe</p>
            <h2 className="serif h-section max-w-[16ch]">Five ideas that shape every screen.</h2>
          </Reveal>
          <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {BELIEFS.map((b, i) => (
              <Reveal key={b.title} delay={(i % 3) * 70}>
                <article className="card hover-lift h-full rounded-xl p-6">
                  <span className="icon-tile">
                    <b.icon size={22} />
                  </span>
                  <h3 className="mt-4 text-[17px] font-semibold tracking-[-0.02em]">{b.title}</h3>
                  <p className="mt-1.5 text-[15px] leading-[1.5] text-[var(--s-ink-2)]">{b.text}</p>
                </article>
              </Reveal>
            ))}
            <Reveal delay={140}>
              <article className="flex h-full flex-col justify-between rounded-xl bg-[var(--s-brand)] p-6 text-white">
                <p className="text-[20px] leading-[1.2] font-semibold tracking-[-0.025em]">Want to see how these ideas feel during a real service?</p>
                <Link to="/contact?topic=demo" className="btn btn-light mt-8 self-start">
                  Book a demo <ArrowRight size={16} weight="bold" />
                </Link>
              </article>
            </Reveal>
          </div>
        </Wrap>
      </section>

      <section className="py-14 lg:py-20">
        <Wrap>
          <Reveal className="text-center">
            <p className="eyebrow mb-3">How we work with you</p>
            <h2 className="serif h-section mx-auto max-w-[18ch]">You will talk to people who know the product.</h2>
          </Reveal>
          <ol className="mt-9 grid gap-3 md:grid-cols-3">
            {PROMISES.map((p, i) => (
              <Reveal key={p.title} delay={i * 90}>
                <li className="card hover-lift h-full rounded-xl p-6">
                  <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--s-brand)] text-[15px] font-semibold text-white">{i + 1}</span>
                  <h3 className="mt-4 text-[18px] font-semibold tracking-[-0.02em]">{p.title}</h3>
                  <p className="mt-1.5 text-[15px] leading-[1.5] text-[var(--s-ink-2)]">{p.text}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </Wrap>
      </section>

      <Closing
        title="Let us show you what one system feels like."
        sub="Tell us about your restaurant and we will walk you through it with your own menu in place."
      />
    </>
  )
}
