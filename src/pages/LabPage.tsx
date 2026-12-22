import type { AccountLab, Progress } from '../lab/storage'
import { emptyAnswers } from '../lab/insights'
import { compare, metrics } from '../lab/insights'
import { Check } from '../lab/Check'
import { useRef, useState } from 'react'
import { simulate } from '../lab/engine'
import { scenarios } from '../lab/scenarios'
import type { Decision, LedgerEntry, Simulation, Week } from '../lab/types'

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

function preview(
  weeks: readonly Week[],
  history: Decision[],
  fields: typeof blank,
) {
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

function Balances({ row, last }: { row: LedgerEntry; last: boolean }) {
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
          {last
            ? 'This amount stays unpaid at the end.'
            : 'Unpaid bills come out of next week’s money first.'}{' '}
          {row.closing.savings > 0 && 'Try a withdrawal to cover more.'}
        </p>
      )}
    </div>
  )
}

function Summary({ run, title }: { run: Simulation; title: string }) {
  const tight = run.ledger.reduce((a, b) => {
    if (a.closing.deferred !== b.closing.deferred)
      return b.closing.deferred > a.closing.deferred ? b : a
    return b.closing.cash < a.closing.cash ? b : a
  })
  const gap = tight.closing.deferred
  const available = Math.min(gap, tight.closing.savings)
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
        {gap ? (
          <>
            Week {tight.week} ended with {money(gap)} unpaid, your largest
            shortfall.{' '}
            {available > 0 && (
              <>
                Withdrawing {money(available)} more from savings that week would
                have reduced it to {money(gap - available)}.{' '}
              </>
            )}
            {gap > available && (
              <>
                Even using all savings, you needed {money(gap - available)} more
                to pay in full.
              </>
            )}
          </>
        ) : (
          <>
            You covered every bill. Your lowest closing cash was{' '}
            {money(tight.closing.cash)} in week {tight.week}, with{' '}
            {money(tight.closing.savings)} in savings.
          </>
        )}
      </p>
    </section>
  )
}

function Timeline({ run }: { run: Simulation }) {
  const series = [
    ['cash', 'Cash', 'bg-forest'],
    ['savings', 'Savings', 'bg-sage'],
    ['deferred', 'Owed', 'bg-amber-700'],
  ] as const
  const max = Math.max(
    1,
    ...run.ledger.flatMap((r) => Object.values(r.closing)),
  )
  return (
    <section className="card mt-6">
      <h2 className="font-bold">Weekly balances</h2>
      <p className="mb-4 text-sm text-muted">
        Each bar shows a week-end balance on the same dollar scale.
      </p>
      <div className="grid gap-5 sm:grid-cols-2">
        {run.ledger.map((r) => (
          <div key={r.week}>
            <h3 className="font-semibold">Week {r.week}</h3>
            <dl>
              {series.map(([key, label, color]) => (
                <div key={key} className="flex items-center gap-2 py-1 text-sm">
                  <dt className="w-16">{label}</dt>
                  <dd className="flex flex-1 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="flex-1 rounded bg-stone-100"
                    >
                      <span
                        className={'block h-2 rounded ' + color}
                        style={{ width: (r.closing[key] / max) * 100 + '%' }}
                      />
                    </span>
                    <span className="w-20 text-right tabular-nums">
                      {money(r.closing[key])}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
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
            <Line name="Extra cost due" value={r.unexpected} />
            <Line name="Extra cost paid" value={r.unexpectedPaid} />
            <Line name="Optional spending" value={r.spend} />
            <Line name="Deposited" value={r.save} />
            <Line name="Ending savings" value={r.closing.savings} />
          </dl>
        </details>
      ))}
    </section>
  )
}

function Explore({
  history,
  scenario,
  run,
}: {
  history: Decision[]
  scenario: number
  run: Simulation
}) {
  const { weeks, goal, topic } = scenarios[scenario]
  const [idx, setIdx] = useState(0)
  const original = history[idx]
  const [edit, setEdit] = useState<Partial<typeof blank>>({})
  const keys = ['withdraw', 'spend', 'save'] as const
  const value = (k: (typeof keys)[number]) =>
    edit[k] ?? String(original[k] / 100)
  function attempt() {
    try {
      return compare(weeks, history, idx, {
        week: idx + 1,
        withdraw: parseAmount(value('withdraw')),
        spend: parseAmount(value('spend')),
        save: parseAmount(value('save')),
      })
    } catch {
      return {
        error:
          'Enter nonnegative dollar amounts with at most two decimal places.',
      }
    }
  }
  const result = attempt()
  const m = metrics(run)
  const next = m.covered < 4 ? 'budgeting' : (topic ?? 'saving')
  const alt = result.run
  return (
    <>
      <section className="card mt-5">
        <h2 className="text-xl font-bold">How your plan held up</h2>
        <dl className="my-3 grid gap-3 sm:grid-cols-2">
          {[
            [
              'Bills covered',
              m.covered + '/4 weeks',
              'Weeks ending with nothing overdue',
            ],
            [
              'Emergency cushion',
              money(m.reserve),
              'Lowest week-end cash plus savings, before any unpaid bills',
            ],
            [
              'Saving consistency',
              m.deposits + '/4 weeks',
              'Weeks with a deposit',
            ],
            [
              'Flexible spending',
              money(m.spending),
              'Optional purchases you could reconsider',
            ],
            [
              'Recovery',
              String(m.recovered),
              'Weeks that cleared all previously unpaid bills',
            ],
          ].map(([name, num, desc]) => (
            <div key={name} className="rounded-xl bg-mint p-4">
              <dt className="text-sm">{name}</dt>
              <dd className="text-xl font-bold">{num}</dd>
              <dd className="text-sm text-muted">{desc}</dd>
            </div>
          ))}
        </dl>
        {goal && (
          <p>
            {' '}
            Laptop goal · {money(run.balance.savings)} saved of {money(goal)}.{' '}
            {run.balance.savings >= goal && !run.balance.deferred
              ? 'Goal reached with bills paid.'
              : money(Math.max(0, goal - run.balance.savings)) +
                ' still needed for the savings target. Check unpaid bills too.'}
          </p>
        )}
        <p>
          {m.covered < 4
            ? 'Practice planning for bills before spending.'
            : next === 'credit'
              ? 'Review borrowing costs beyond this month.'
              : 'Try building a reserve for a smaller paycheck.'}
        </p>
        {location.protocol === 'file:' ? (
          <p>
            Suggested library topic · {next}. Sign in on the full site to
            browse.
          </p>
        ) : (
          <a
            href={'/resources?topic=' + next}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline"
          >
            Explore {next} resources in a new tab (sign-in required)
          </a>
        )}
      </section>
      <section className="card mt-5">
        <h2 className="text-xl font-bold">What if?</h2>
        <p className="text-sm text-muted">
          Change one week. All other decisions stay fixed. Your original run is
          safe.
        </p>
        <label className="field-label mt-3">
          Change a week
          <select
            className="field"
            value={idx}
            onChange={(e) => {
              setIdx(Number(e.target.value))
              setEdit({})
            }}
          >
            {history.map((r, i) => (
              <option key={i} value={i}>
                Week {r.week}
              </option>
            ))}
          </select>
        </label>
        <div className="my-3 grid gap-3 sm:grid-cols-3">
          {keys.map((k) => (
            <label className="field-label" key={k}>
              Alternative {k}
              <input
                className="field"
                inputMode="decimal"
                value={value(k)}
                onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <div aria-live="polite">
          {alt ? (
            <>
              <table className="w-full text-right text-sm tabular-nums">
                <thead>
                  <tr>
                    <th className="text-left">Balance</th>
                    <th>Original</th>
                    <th>What if</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ...run.ledger.map((r, i) => ({
                      name: 'Week ' + (i + 1) + ' owed',
                      a: r.closing.deferred,
                      b: alt.ledger[i].closing.deferred,
                    })),
                    {
                      name: 'Final cash',
                      a: run.balance.cash,
                      b: alt.balance.cash,
                    },
                    {
                      name: 'Final savings',
                      a: run.balance.savings,
                      b: alt.balance.savings,
                    },
                  ].map(({ name, a, b }) => (
                    <tr className={a !== b ? 'bg-mint' : ''} key={name}>
                      <th className="py-2 text-left">{name}</th>
                      <td>{money(a)}</td>
                      <td>{money(b)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 rounded-xl bg-mint p-3">
                Largest unpaid balance changes from {money(m.peak)} to{' '}
                {money(metrics(alt).peak)}. Bills fully covered in{' '}
                {metrics(alt).covered} of 4 weeks.
              </p>
            </>
          ) : (
            <p role="alert">{result.error}</p>
          )}
        </div>
        <button className="mt-3 underline" onClick={() => setEdit({})}>
          Reset alternative
        </button>
      </section>
    </>
  )
}

export default function LabPage({
  initial = 0,
  account,
}: {
  initial?: number
  account?: AccountLab
}) {
  const [before, setBefore] = useState(
    account?.current.before ?? emptyAnswers(),
  )
  const [after, setAfter] = useState(account?.current.after ?? emptyAnswers())
  const [note, setNote] = useState(account?.current.note ?? '')
  function persist(change: Partial<Progress>) {
    account?.save({
      scenario,
      history,
      before,
      after,
      note: account.current.note,
      ...change,
    })
  }
  const [scenario, setScenario] = useState(scenarios[initial] ? initial : 0)
  const { weeks, title, intro, repair } = scenarios[scenario]
  const [history, setHistory] = useState<Decision[]>(
    account?.current.history ?? [],
  )
  const [previous, setPrevious] = useState<Simulation | undefined>(() =>
    account?.previous ? simulate(weeks, account.previous.history) : undefined,
  )
  const [fields, setFields] = useState(blank)
  const heading = useRef<HTMLHeadingElement>(null)
  const run = simulate(weeks, history)
  const event = weeks[history.length]
  const draft = run.complete ? undefined : preview(weeks, history, fields)
  function finishWeek() {
    if (draft?.decision) advance([...history, draft.decision])
  }
  function advance(next: Decision[]) {
    setFields(blank)
    setHistory(next)
    if (!next.length) {
      setBefore(emptyAnswers())
      setAfter(emptyAnswers())
      setNote('')
    } else persist({ history: next })
    requestAnimationFrame(() => heading.current?.focus())
  }
  return (
    <fieldset className="mx-auto min-w-0 max-w-5xl" disabled={account?.busy}>
      <p className="eyebrow">Financial Decision Lab</p>
      <h1
        ref={heading}
        tabIndex={-1}
        className="mt-2 text-3xl font-bold tracking-tight outline-none"
      >
        {run.complete ? 'Your four-week results' : title}
      </h1>
      {!run.complete && (
        <p className="mt-2 max-w-2xl text-muted">
          {intro} Cover your bills and decide how much to spend or save before
          the next paycheck.
        </p>
      )}
      {!history.length && (!previous || account) ? (
        <label className="field-label mt-4">
          Practice scenario
          <select
            className="field"
            value={scenario}
            onChange={(e) => {
              if (account) return account.start(Number(e.target.value))
              setScenario(Number(e.target.value))
              setBefore(emptyAnswers())
              setFields(blank)
            }}
          >
            {scenarios.map((item, i) => (
              <option key={item.title} value={i}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="mt-3 text-sm">Scenario · {title}</p>
      )}
      {(!history.length || run.complete) && (
        <Check
          key={scenario + String(run.complete)}
          scenario={scenario}
          before={before}
          setBefore={(a) => {
            setBefore(a)
            persist({ before: a })
          }}
          answers={after}
          setAnswers={(a) => {
            setAfter(a)
            persist({ after: a })
          }}
          after={run.complete}
        />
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
              Week {history.length + 1} {scenario === 6 ? 'funds' : 'paycheck'}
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
                <strong>
                  {scenario < 3 ? 'Surprise expense' : 'Extra expense'}
                </strong>{' '}
                · {repair} · {money(event.unexpected)} this week.
              </p>
            )}
            <p className="mt-4 text-sm text-mint">
              Cash and withdrawals pay old bills first, then essentials and
              extra costs. Unpaid bills carry over without fees. Savings stay
              put unless you withdraw them.
            </p>
          </section>
          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault()
              finishWeek()
            }}
          >
            <h2 className="text-xl font-bold">Plan your week</h2>
            <p className="mt-1 text-sm text-muted">
              You have{' '}
              <strong>
                {money(
                  simulate(weeks, [
                    ...history,
                    {
                      week: history.length + 1,
                      withdraw: 0,
                      save: 0,
                      spend: 0,
                    },
                  ]).balance.cash,
                )}
              </strong>{' '}
              after bills before withdrawals. Enter dollars. Blank amounts count
              as zero. Remaining cash rolls over.
            </p>
            <p className="mt-2 text-sm text-muted" id="lab-help">
              {history.length === 0
                ? 'Leave withdrawals blank to start. Try entering 10 for optional spending and 5 for savings. Watch the balances change below.'
                : 'Withdraw to move savings back into cash. Bills are paid automatically before optional spending and deposits.'}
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
                  aria-describedby="lab-help"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      finishWeek()
                    }
                  }}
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
              <Balances
                row={draft.row}
                last={history.length === weeks.length - 1}
              />
            ) : (
              <p role="alert" className="mt-4 text-sm text-red-800">
                {draft.error}
              </p>
            )}
            <button
              type="button"
              onClick={finishWeek}
              disabled={!draft.decision}
              className="button mt-4 w-full"
            >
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
          <Explore history={history} scenario={scenario} run={run} />
          <button
            className="button mt-5"
            onClick={() => {
              if (account) return account.start(scenario)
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
      {history.length > 0 && <Timeline run={run} />}
      {run.complete && (
        <section className="card mt-6">
          <h2 className="font-bold">Before you replay</h2>
          <p className="mt-2">
            Which week left you with the least cash? What would change if you
            moved an optional purchase to a later week?
          </p>
          <label className="field-label mt-4">
            What will you try next time? (optional)
            <textarea
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="field"
              placeholder="I’ll keep more cash available in week…"
            />
          </label>
          <p className="mt-1 text-sm text-muted">
            {account
              ? 'Only save notes you want stored in your account. Avoid personal details.'
              : 'Your note clears when you start another run.'}
          </p>
          {account && (
            <button
              className="button mt-3 mr-4"
              disabled={note === account.current.note}
              onClick={() => persist({ note })}
            >
              {note === account.current.note && note
                ? 'Reflection saved'
                : !note && account.current.note
                  ? 'Delete saved reflection'
                  : 'Save reflection'}
            </button>
          )}
          <button
            className="mt-5 font-semibold underline"
            onClick={() => {
              if (account) return account.start(scenario)
              setPrevious(undefined)
              advance([])
            }}
          >
            {account
              ? 'Choose a new scenario'
              : 'Clear results and choose a scenario'}
          </button>
        </section>
      )}
      {history.length > 0 && <Ledger title="Weekly breakdown" run={run} />}
      {previous && run.complete && (
        <Ledger title="Previous breakdown" run={previous} />
      )}
      <p className="mt-6 text-xs text-muted">
        Fictional money only.{' '}
        {account
          ? 'Completed weeks and quiz answers save to your account.'
          : 'Leaving or refreshing this page clears your runs.'}
      </p>
    </fieldset>
  )
}
