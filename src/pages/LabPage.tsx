import { useRef, useState } from 'react'
import { simulate } from '../lab/engine'
import { irregularIncome as weeks } from '../lab/scenarios/irregular-income'
import type { Decision, LedgerEntry, Simulation } from '../lab/types'

const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})
const money = (cents: number) => dollars.format(cents / 100)
const blank = { withdraw: '', spend: '', save: '' }

function parseAmount(text: string) {
  if (!text) return 0
  if (!/^(?:\d{1,9}(?:\.\d{0,2})?|\.\d{1,2})$/.test(text))
    throw new Error(
      'Use positive dollar amounts or zero, with up to two decimal places.',
    )
  const [whole, fraction = ''] = text.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

function preview(history: Decision[], fields: typeof blank) {
  const week = history.length + 1
  try {
    const decision = {
      week,
      withdraw: parseAmount(fields.withdraw),
      spend: parseAmount(fields.spend),
      save: parseAmount(fields.save),
    }
    const row = simulate(weeks, [...history, decision]).ledger[week - 1]
    return { decision, row }
  } catch (error) {
    if (!(error instanceof Error)) throw error
    if (error.message === 'Insufficient savings')
      return { error: 'Withdraw only what you have in savings.' }
    if (error.message === 'Insufficient cash')
      return {
        error:
          'Reduce spending or deposits. Bills come first, and you can only use cash left after payments.',
      }
    if (error.message.startsWith('Use positive'))
      return { error: error.message }
    throw error
  }
}

function Line({ name, value }: { name: string; value: number }) {
  return (
    <div className="flex justify-between gap-2 py-1.5 text-sm">
      <dt>{name}</dt>
      <dd className="font-semibold tabular-nums">{money(value)}</dd>
    </div>
  )
}

function Balances({ row }: { row: LedgerEntry }) {
  return (
    <div aria-live="polite" className="mt-5 rounded-xl bg-mint p-4">
      <h3 className="font-semibold">After this week</h3>
      <dl>
        <Line name="Cash left" value={row.closing.cash} />
        <Line name="Savings" value={row.closing.savings} />
        <Line name="Still owed" value={row.closing.deferred} />
      </dl>
      {row.closing.deferred > 0 && (
        <p className="mt-2 text-sm text-amber-950">
          {row.week === weeks.length
            ? 'This amount stays unpaid at the end.'
            : 'Unpaid bills come out of next week’s money first.'}{' '}
          {row.closing.savings > 0 && 'Try a withdrawal to cover more.'}
        </p>
      )}
    </div>
  )
}

function Summary({ run, title }: { run: Simulation; title: string }) {
  const unpaid = run.ledger.filter((r) => r.closing.deferred > 0)
  return (
    <section className="card">
      <h3 className="text-xl font-bold">{title}</h3>
      <dl className="mt-3">
        <Line name="Cash left" value={run.balance.cash} />
        <Line name="Savings" value={run.balance.savings} />
        <Line name="Still owed" value={run.balance.deferred} />
        <Line
          name="Optional spending"
          value={run.ledger.reduce((sum, r) => sum + r.spend, 0)}
        />
        <Line
          name="Most owed at week end"
          value={Math.max(...run.ledger.map((r) => r.closing.deferred))}
        />
      </dl>
      <p className="mt-3 rounded-xl bg-mint p-4 text-sm">
        {unpaid.length
          ? 'You ended ' +
            unpaid.length +
            ' of 4 weeks with unpaid bills. Try keeping more cash available before a smaller paycheck.'
          : 'You covered every bill on time. How much cash did you need going into the smaller paycheck?'}
      </p>
    </section>
  )
}

function Ledger({ run, title }: { run: Simulation; title: string }) {
  return (
    <section className="mt-6">
      <h3 className="mb-3 font-semibold">{title}</h3>
      {run.ledger.map((r) => (
        <details
          key={r.week}
          className="mb-2 rounded-xl border border-line bg-white px-4 py-3"
        >
          <summary className="cursor-pointer text-sm font-semibold">
            Week {r.week} · {money(r.closing.cash)} cash ·{' '}
            {money(r.closing.deferred)} owed
          </summary>
          <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
            <Line name="Starting cash" value={r.opening.cash} />
            <Line name="Starting savings" value={r.opening.savings} />
            <Line name="Income" value={r.income} />
            <Line name="Withdrawn" value={r.withdraw} />
            <Line name="Previous bills due" value={r.opening.deferred} />
            <Line name="Previous bills paid" value={r.deferredPaid} />
            <Line name="Essentials due" value={r.essentials} />
            <Line name="Essentials paid" value={r.essentialsPaid} />
            <Line name="Repair due" value={r.unexpected} />
            <Line name="Repair paid" value={r.unexpectedPaid} />
            <Line name="Optional spending" value={r.spend} />
            <Line name="Deposited" value={r.save} />
            <Line name="Ending savings" value={r.closing.savings} />
          </dl>
        </details>
      ))}
    </section>
  )
}

export default function LabPage() {
  const [history, setHistory] = useState<Decision[]>([])
  const [previous, setPrevious] = useState<Simulation>()
  const [fields, setFields] = useState(blank)
  const heading = useRef<HTMLHeadingElement>(null)
  const run = simulate(weeks, history)
  const event = weeks[history.length]
  const draft = run.complete ? undefined : preview(history, fields)
  function advance(next: Decision[]) {
    setFields(blank)
    setHistory(next)
    requestAnimationFrame(() => heading.current?.focus())
  }
  return (
    <div className="mx-auto max-w-5xl">
      <p className="eyebrow">Financial Decision Lab</p>
      <h1
        ref={heading}
        tabIndex={-1}
        className="mt-2 text-3xl font-bold tracking-tight outline-none"
      >
        {run.complete ? 'Your four-week results' : 'Irregular income'}
      </h1>
      {!run.complete && (
        <p className="mt-2 max-w-2xl text-muted">
          Your hours at a part-time job change each week. Cover your bills and
          decide how much to spend or save before the next paycheck.
        </p>
      )}
      <ol aria-label="Progress" className="my-6 grid grid-cols-4 gap-2">
        {weeks.map((_, i) => (
          <li
            key={i}
            aria-current={i === history.length ? 'step' : undefined}
            className={
              'rounded-lg py-2 text-center text-sm font-semibold ' +
              (i < history.length
                ? 'bg-mint text-forest'
                : i === history.length
                  ? 'bg-forest text-white'
                  : 'bg-stone-200 text-muted')
            }
          >
            Week {i + 1}
            {i < history.length ? ' ✓' : ''}
          </li>
        ))}
      </ol>
      {draft ? (
        <div className="grid items-start gap-5 md:grid-cols-2">
          <section className="rounded-2xl bg-forest p-6 text-white">
            <h2 className="font-semibold">
              Week {history.length + 1} paycheck
            </h2>
            <p className="my-3 text-4xl font-bold tabular-nums">
              {money(event.income)}
            </p>
            <dl className="border-y border-white/25 py-3">
              <Line name="Starting cash" value={run.balance.cash} />
              <Line name="Available savings" value={run.balance.savings} />
            </dl>
            <h3 className="mt-5 mb-1 font-semibold">Bills due</h3>
            <dl>
              <Line name="Carried over" value={run.balance.deferred} />
              <Line name="Essentials" value={event.essentials} />
            </dl>
            {event.unexpected > 0 && (
              <p
                role="status"
                className="mt-3 rounded-xl bg-amber-100 p-4 text-sm text-amber-950"
              >
                <strong>Surprise expense</strong> · Your bike needs a{' '}
                {money(event.unexpected)} repair this week.
              </p>
            )}
            <p className="mt-4 text-sm text-mint">
              Cash and withdrawals pay old bills first, then essentials and
              repairs. Unpaid bills carry over without fees. Savings stay put
              unless you withdraw them.
            </p>
          </section>
          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault()
              if (draft.decision) advance([...history, draft.decision])
            }}
          >
            <h2 className="text-xl font-bold">Plan your week</h2>
            <p className="mt-1 text-sm text-muted">
              Enter dollars. Blank amounts count as zero.
            </p>
            {(['withdraw', 'spend', 'save'] as const).map((key) => (
              <label key={key} className="field-label mt-4">
                {
                  {
                    withdraw: 'Withdraw from savings',
                    spend: 'Optional spending',
                    save: 'Deposit into savings',
                  }[key]
                }
                <input
                  className="field"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={fields[key]}
                  onChange={(e) =>
                    setFields({ ...fields, [key]: e.target.value })
                  }
                />
              </label>
            ))}
            {draft.row ? (
              <Balances row={draft.row} />
            ) : (
              <p role="alert" className="mt-4 text-sm text-red-800">
                {draft.error}
              </p>
            )}
            <button disabled={!draft.decision} className="button mt-4 w-full">
              {history.length === weeks.length - 1
                ? 'See results'
                : 'Finish week ' + (history.length + 1)}
            </button>
          </form>
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <Summary title="This run" run={run} />
            {previous && <Summary title="Previous run" run={previous} />}
          </div>
          <button
            className="button mt-5"
            onClick={() => {
              setPrevious(run)
              advance([])
            }}
          >
            Replay and compare
          </button>
          <p className="mt-2 text-sm text-muted">
            Try moving a purchase to a different week. Compare savings and
            unpaid bills after your next run.
          </p>
        </>
      )}
      {history.length > 0 && <Ledger title="Weekly breakdown" run={run} />}
      {previous && run.complete && (
        <Ledger title="Previous breakdown" run={previous} />
      )}
      <p className="mt-6 text-xs text-muted">
        Fictional money only. Leaving or refreshing this page clears your runs.
      </p>
    </div>
  )
}
