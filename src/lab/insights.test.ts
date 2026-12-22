import { it, expect } from 'vitest'
import { focusTopic, metrics, compare } from './insights'
import { scenarios } from './scenarios'
import { simulate } from './engine'
it.each(scenarios)('replays $title with the same ledger', ({ weeks }) => {
  expect(weeks).toHaveLength(4)
  const plan = weeks.map((_, i) => ({
    week: i + 1,
    save: 0,
    spend: 0,
    withdraw: 0,
  }))
  const result = simulate(weeks, plan)
  expect(result.complete).toBe(true)
  expect(compare(weeks, plan, 2, plan[2]).run).toEqual(result)
  expect(metrics(result).covered).toBe(
    result.ledger.filter((r) => !r.closing.deferred).length,
  )
})
it('uses only known gaps', () => {
  const gaps = { budgeting: 0, credit: null, saving: null, investing: 0 }
  expect(focusTopic(gaps)).toBeUndefined()
  expect(focusTopic({ ...gaps, credit: 0.8, saving: 0.4 })).toBe('credit')
})
