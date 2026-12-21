import { ArrowBendDoubleUpLeft, ArrowBendUpLeft, Check, EnvelopeSimple, MagnifyingGlass, PaperPlaneTilt, PencilSimpleLine, Trash, Tray, X } from '@phosphor-icons/react'
import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { Avatar, Badge, Button, Card, Drawer, Empty, Field, Input, Modal, Page, PageHeader, Segmented } from '../components/ui'
import { confirm } from '../lib/confirm'
import { dateKey, fmtDate, fmtTime } from '../lib/format'
import { useT } from '../lib/i18n'
import { useStore } from '../store'
import type { Employee, Message } from '../types'

const SUBJECT_MAX = 120
const BODY_MAX = 5000

interface Compose {
  to: string[]
  subject: string
  body: string
}

const when = (at: number) => (dateKey(new Date(at)) === dateKey(new Date()) ? fmtTime(at) : fmtDate(at))
const whenLong = (at: number) => `${fmtDate(at, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · ${fmtTime(at)}`

export default function Messages() {
  const t = useT()
  const myId = useStore((s) => s.userId)
  const messages = useStore((s) => s.messages)
  const employees = useStore((s) => s.employees)
  const { markRead, deleteMessage, toast } = useStore.getState()
  const [box, setBox] = useState<'inbox' | 'sent'>('inbox')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Compose | null>(null)

  const people = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees])
  const nameOf = (id: string) => (id === myId ? 'Me' : (people.get(id)?.name ?? 'Former team member'))
  const namesOf = (ids: string[]) => ids.map(nameOf).join(', ')
  /** everyone a message can be sent to: the team, without the people still waiting for a role */
  const colleagues = useMemo(() => employees.filter((e) => e.id !== myId && e.status !== 'pending'), [employees, myId])

  const unread = messages.filter((m) => m.inbox && !m.read).length
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const name = (id: string) => people.get(id)?.name.toLowerCase() ?? ''
    return messages
      .filter((m) => (box === 'inbox' ? m.inbox : m.sent))
      .filter((m) => !needle || m.subject.toLowerCase().includes(needle) || m.body.toLowerCase().includes(needle) || name(m.fromId).includes(needle) || m.toIds.some((id) => name(id).includes(needle)))
  }, [messages, box, q, people])
  const open = messages.find((m) => m.id === openId) ?? null

  const read = (m: Message) => {
    setOpenId(m.id)
    markRead(m.id)
  }
  const reply = (m: Message, all: boolean) => {
    const ids = all ? [m.fromId, ...m.toIds] : [m.fromId]
    // only people still on the team can be written to
    const to = [...new Set(ids)].filter((id) => id !== myId && colleagues.some((e) => e.id === id))
    setDraft({ to, subject: /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`.slice(0, SUBJECT_MAX), body: '' })
    setOpenId(null)
  }
  const remove = async (m: Message) => {
    const ok = await confirm({ title: 'Delete this message?', body: 'It is removed from your messages only. Other people keep their copy.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    deleteMessage(m.id)
    setOpenId(null)
    toast('Message deleted')
  }

  return (
    <Page>
      <PageHeader title={t('Messages')} sub={unread ? `${unread} unread · notes between you and the rest of the team` : 'Notes between you and the rest of the team.'}>
        <Button variant="primary" onClick={() => setDraft({ to: [], subject: '', body: '' })}>
          <PencilSimpleLine size={16} weight="bold" /> New message
        </Button>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented
          value={box}
          onChange={setBox}
          options={[
            { value: 'inbox', label: unread ? `Inbox · ${unread}` : 'Inbox' },
            { value: 'sent', label: 'Sent' },
          ]}
        />
        <div className="relative w-full sm:w-72">
          <MagnifyingGlass size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by person, subject or text" aria-label="Search messages" className="pl-9" />
        </div>
      </div>

      <Card pad={false} className="overflow-hidden">
        {list.length === 0 ? (
          <Empty
            icon={box === 'inbox' ? <Tray size={32} /> : <PaperPlaneTilt size={32} />}
            title={q.trim() ? 'No messages match your search' : box === 'inbox' ? 'Your inbox is empty' : 'Nothing sent yet'}
            sub={q.trim() ? undefined : 'Use “New message” to write to one person or the whole team.'}
          />
        ) : (
          <ul>
            {list.map((m) => {
              const fresh = box === 'inbox' && !m.read
              const who = box === 'inbox' ? nameOf(m.fromId) : `To: ${namesOf(m.toIds)}`
              const face = people.get(box === 'inbox' ? m.fromId : m.toIds[0])
              return (
                <li key={m.id} className="border-t border-line first:border-t-0">
                  <button onClick={() => read(m)} className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-surface-2/70 sm:px-4">
                    <span className={clsx('h-2 w-2 shrink-0 rounded-full', fresh ? 'bg-brand' : 'bg-transparent')} aria-label={fresh ? 'Unread' : undefined} />
                    <Avatar name={face?.name ?? '?'} hue={face?.hue} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={clsx('truncate text-sm', fresh ? 'font-semibold text-ink' : 'font-medium text-ink-2')}>{who}</span>
                        <span className="tnum shrink-0 text-xs text-ink-3">{when(m.at)}</span>
                      </span>
                      <span className={clsx('block truncate text-sm text-ink', fresh && 'font-semibold')}>{m.subject}</span>
                      <span className="block truncate text-[13px] text-ink-2">{m.body}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Drawer
        open={!!open}
        onClose={() => setOpenId(null)}
        title={open?.subject ?? ''}
        footer={
          open && (
            <>
              <Button size="lg" variant="danger" onClick={() => void remove(open)} aria-label="Delete message">
                <Trash size={18} />
              </Button>
              {open.fromId !== myId && open.toIds.length > 1 && (
                <Button size="lg" className="flex-1" onClick={() => reply(open, true)}>
                  <ArrowBendDoubleUpLeft size={18} /> Reply all
                </Button>
              )}
              {open.fromId !== myId && (
                <Button size="lg" variant="primary" className="flex-1" disabled={!colleagues.some((e) => e.id === open.fromId)} onClick={() => reply(open, false)}>
                  <ArrowBendUpLeft size={18} /> Reply
                </Button>
              )}
            </>
          )
        }
      >
        {open && (
          <>
            <div className="flex items-center gap-3">
              <Avatar name={people.get(open.fromId)?.name ?? '?'} hue={people.get(open.fromId)?.hue} size={40} />
              <div className="min-w-0 text-sm">
                <p className="font-semibold">
                  {nameOf(open.fromId)} {people.get(open.fromId)?.role && <Badge className="ml-1">{people.get(open.fromId)!.role}</Badge>}
                </p>
                <p className="text-[13px] text-ink-2">{whenLong(open.at)}</p>
              </div>
            </div>
            <p className="mt-3 text-[13px] text-ink-2">
              <span className="font-medium">To:</span> {namesOf(open.toIds)}
            </p>
            <p className="mt-4 border-t border-line pt-4 text-[15px] leading-relaxed break-words whitespace-pre-wrap text-ink">{open.body}</p>
          </>
        )}
      </Drawer>

      {draft && <ComposeModal first={draft} colleagues={colleagues} onClose={() => setDraft(null)} />}
    </Page>
  )
}

function ComposeModal({ first, colleagues, onClose }: { first: Compose; colleagues: Employee[]; onClose: () => void }) {
  const { sendMessage, toast } = useStore.getState()
  const [m, setM] = useState(first)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)

  const needle = q.trim().toLowerCase()
  const found = colleagues.filter((e) => !needle || e.name.toLowerCase().includes(needle) || e.role.toLowerCase().includes(needle))
  const chosen = colleagues.filter((e) => m.to.includes(e.id))
  const everyone = colleagues.length > 0 && chosen.length === colleagues.length
  const toggle = (id: string) => setM({ ...m, to: m.to.includes(id) ? m.to.filter((x) => x !== id) : [...m.to, id] })
  const ready = m.to.length > 0 && m.subject.trim().length > 0 && m.body.trim().length > 0

  const send = async () => {
    if (!ready || busy) return
    setBusy(true)
    const ok = await sendMessage({ to: m.to, subject: m.subject.trim(), body: m.body.trim() })
    setBusy(false)
    if (!ok) return
    toast(m.to.length === 1 ? `Message sent to ${chosen[0]?.name ?? 'your colleague'}` : `Message sent to ${m.to.length} people`)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="New message"
      width={600}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!ready || busy} onClick={() => void send()}>
            <PaperPlaneTilt size={16} weight="bold" /> Send
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-ink-2">To</span>
            <button type="button" className="text-[13px] font-semibold text-brand" onClick={() => setM({ ...m, to: everyone ? [] : colleagues.map((e) => e.id) })}>
              {everyone ? 'Clear everyone' : 'Whole team'}
            </button>
          </div>
          {chosen.length > 0 && (
            <ul className="mb-2 flex flex-wrap gap-1.5">
              {chosen.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => toggle(e.id)} aria-label={`Remove ${e.name}`} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-brand-soft pr-2 pl-3 text-[13px] font-medium text-brand">
                    {e.name} <X size={13} weight="bold" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="relative">
            <MagnifyingGlass size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the team by name or role" aria-label="Search the team" className="pl-9" autoFocus={first.to.length === 0} />
          </div>
          <ul className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-line">
            {found.length === 0 && <li className="px-3 py-4 text-center text-[13px] text-ink-2">{colleagues.length ? 'Nobody on the team matches' : 'There is nobody else on the team yet'}</li>}
            {found.map((e) => {
              const on = m.to.includes(e.id)
              return (
                <li key={e.id} className="border-t border-line first:border-t-0">
                  <button type="button" aria-pressed={on} onClick={() => toggle(e.id)} className={clsx('flex w-full items-center gap-3 px-3 py-2 text-left', on ? 'bg-brand-soft/60' : 'hover:bg-surface-2')}>
                    <Avatar name={e.name} hue={e.hue} size={30} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{e.name}</span>
                      <span className="block truncate text-xs text-ink-2">
                        {e.role || 'No role'}
                        {e.status === 'on_leave' && ' · on leave'}
                      </span>
                    </span>
                    <span className={clsx('flex h-5 w-5 shrink-0 items-center justify-center rounded border', on ? 'border-transparent bg-brand text-on-brand' : 'border-ink-3/60')}>{on && <Check size={13} weight="bold" />}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
        <Field label="Subject">
          <Input value={m.subject} maxLength={SUBJECT_MAX} onChange={(e) => setM({ ...m, subject: e.target.value })} placeholder="What is this about?" />
        </Field>
        <Field label="Message" hint={m.body.length > BODY_MAX - 500 ? `${BODY_MAX - m.body.length} characters left` : undefined}>
          <textarea
            value={m.body}
            maxLength={BODY_MAX}
            rows={6}
            autoFocus={first.to.length > 0}
            onChange={(e) => setM({ ...m, body: e.target.value })}
            placeholder="Write your message"
            className="w-full resize-y rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink transition-colors placeholder:text-ink-3 focus:border-brand focus:ring-2 focus:ring-brand/15 focus:outline-none"
          />
        </Field>
        <p className="flex items-center gap-1.5 text-xs text-ink-3">
          <EnvelopeSimple size={14} /> Text only — files and photos cannot be attached.
        </p>
      </div>
    </Modal>
  )
}
