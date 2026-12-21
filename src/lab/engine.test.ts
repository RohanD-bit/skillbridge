import { describe, expect, it } from 'vitest'
import { simulate } from './engine'
import { irregularIncome as weeks } from './scenarios/irregular-income'
import type { Decision } from './types'

function choose(
  week: number,
  amounts: Partial<Omit<Decision, 'week'>> = {},
): Decision {
  return { week, withdraw: 0, spend: 0, save: 0, ...amounts }
}

const early = [
  choose(1, { spend: 3000, save: 1000 }),
  choose(2),
  choose(3, { save: 4000 }),
  choose(4, { save: 5000 }),
]
const delayed = [
  choose(1, { save: 1000 }),
  choose(2),
  choose(3, { spend: 3000, save: 4000 }),
  choose(4, { save: 5000 }),
]

describe('irregular income', () => {
  // The early purchase leaves the repair unpaid until week three. With no late
  // fee, the later $30 repayment costs exactly as much as the delayed purchase.
  // Week four can save only $50 ($20 carried + $90 income - $60 essentials).
  it.each([
    {
      name: 'early',
      history: early,
      cash: [2000, 0, 2000, 0],
      repair: [0, 0, 0, 0],
      due: [0, 3000, 0, 0],
      repayment: [0, 0, 3000, 0],
    },
    {
      name: 'delayed',
      history: delayed,
      cash: [5000, 0, 2000, 0],
      repair: [0, 3000, 0, 0],
      due: [0, 0, 0, 0],
      repayment: [0, 0, 0, 0],
    },
  ])(
    'reconciles the complete $name ledger',
    ({ history, cash, repair, due, repayment }) => {
      const result = simulate(weeks, history)
      expect(result.complete).toBe(true)
      expect(result.ledger).toHaveLength(4)
      let opening = { cash: 0, savings: 0, deferred: 0 }
      result.ledger.forEach((row, i) => {
        const closing = {
          cash: cash[i],
          savings: [1000, 1000, 5000, 10000][i],
          deferred: due[i],
        }
        expect(row).toEqual({
          ...history[i],
          opening,
          closing,
          income: [12000, 4000, 15000, 9000][i],
          essentials: 6000,
          essentialsPaid: 6000,
          unexpected: i === 1 ? 3000 : 0,
          unexpectedPaid: repair[i],
          deferredPaid: repayment[i],
        })
        opening = closing
      })
      expect(result.balance).toEqual(opening)
    },
  )

  it('conserves cash, savings and obligations through partial payments and withdrawals', () => {
    const { ledger } = simulate(weeks, [
      choose(1, { save: 6000 }),
      choose(2, { withdraw: 1000 }),
      choose(3, { withdraw: 500, spend: 200 }),
      choose(4),
    ])
    expect(ledger[1].closing).toEqual({
      cash: 0,
      savings: 5000,
      deferred: 4000,
    })
    for (const row of ledger) {
      const {
        opening,
        closing,
        income,
        withdraw,
        save,
        spend,
        essentials,
        unexpected,
      } = row
      const paid = row.deferredPaid + row.essentialsPaid + row.unexpectedPaid
      expect(closing.cash).toBe(
        opening.cash + income + withdraw - save - spend - paid,
      )
      expect(closing.savings).toBe(opening.savings + save - withdraw)
      expect(closing.deferred).toBe(
        opening.deferred + essentials + unexpected - paid,
      )
    }
  })

  it('pays old bills first and preserves unpaid amounts at completion', () => {
    const result = simulate(
      [
        { income: 0, essentials: 10, unexpected: 5 },
        { income: 7, essentials: 3, unexpected: 2 },
      ],
      [choose(1), choose(2)],
    )
    expect(result.complete).toBe(true)
    expect(result.ledger[1]).toMatchObject({
      deferredPaid: 7,
      essentialsPaid: 0,
      unexpectedPaid: 0,
    })
    expect(result.balance).toEqual({ cash: 0, savings: 0, deferred: 13 })
  })

  it('replays prefixes without duplicating the repair or mutating inputs', () => {
    const history = Object.freeze(early.map((d) => Object.freeze({ ...d })))
    const first = simulate(weeks, history)
    expect(simulate(weeks, history)).toEqual(first)
    for (let i = 0; i < 4; i++) {
      const prefix = simulate(weeks, history.slice(0, i))
      expect(prefix.complete).toBe(false)
      expect(prefix.ledger).toEqual(first.ledger.slice(0, i))
    }
    expect(first.ledger.reduce((n, r) => n + r.unexpected, 0)).toBe(3000)
  })

  it.each([
    { spend: 6001 },
    { save: 6001 },
    { save: 3000, spend: 3001 },
    { withdraw: 1, save: 1 },
  ])('rejects unavailable funds %o', (amounts) => {
    expect(() => simulate(weeks, [choose(1, amounts)])).toThrow(/Insufficient/)
  })

  it.each([
    -1,
    0.1,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
    '0',
    null,
    undefined,
    true,
  ])('rejects invalid cents %s', (value) => {
    for (const key of ['withdraw', 'save', 'spend']) {
      expect(() => simulate(weeks, [{ ...choose(1), [key]: value }])).toThrow(
        /integer cents/,
      )
    }
  })

  it('rejects malformed, repeated, skipped and extra decisions', () => {
    for (const history of [
      [null],
      [{}],
      [{ ...choose(1), extra: 0 }],
      [choose(1), choose(1)],
      [choose(2)],
      [...early, choose(5)],
      Array(1),
    ]) {
      expect(() => simulate(weeks, history as Decision[])).toThrow()
    }
  })

  it('rejects invalid events and arithmetic overflow', () => {
    const event = {
      income: Number.MAX_SAFE_INTEGER,
      essentials: 0,
      unexpected: 0,
    }
    expect(() =>
      simulate([{ ...event, unexpected: -1 }], [choose(1)]),
    ).toThrow()
    expect(() => simulate([event, event], [choose(1), choose(2)])).toThrow()
    expect(() => simulate([], [])).toThrow()
  })
})
