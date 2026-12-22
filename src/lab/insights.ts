import { simulate } from './engine'
import type { Week, Decision, Simulation } from './types'
export function metrics({ ledger }: Simulation) {
  const missed = ledger.filter((r) => r.closing.deferred > 0)
  return {
    covered: ledger.length - missed.length,
    deposits: ledger.filter((r) => r.save > 0).length,
    reserve: Math.min(...ledger.map((r) => r.closing.cash + r.closing.savings)),
    spending: ledger.reduce((n, r) => n + r.spend, 0),
    recovered: ledger.filter(
      (r) => r.opening.deferred > 0 && !r.closing.deferred,
    ).length,
    peak: Math.max(...ledger.map((r) => r.closing.deferred)),
  }
}
export function compare(
  weeks: readonly Week[],
  history: Decision[],
  index: number,
  change: Decision,
) {
  const plan = history.map((d, i) => (i === index ? change : d))
  for (let i = index; i < plan.length; i++) {
    try {
      simulate(weeks, plan.slice(0, i + 1))
    } catch (e) {
      if (!(e instanceof RangeError)) throw e
      return {
        error:
          'Week ' +
          (i + 1) +
          (e.message === 'Insufficient savings'
            ? ' needs more savings for its withdrawal.'
            : ' cannot cover the planned spending and deposit.') +
          ' Adjust the change or replay to revise later decisions.',
      }
    }
  }
  return { run: simulate(weeks, plan) }
}
export const practice = {
  budgeting: 0,
  saving: 10,
  credit: 5,
  investing: 10,
} as const
export function focusTopic(gaps: Record<keyof typeof practice, number | null>) {
  return (Object.keys(practice) as (keyof typeof practice)[])
    .filter((t) => (gaps[t] ?? 0) > 0)
    .sort((a, b) => Number(gaps[b]) - Number(gaps[a]))[0]
}
export type Answers = (number | null)[]
export const emptyAnswers = (): Answers => [null, null, null]
