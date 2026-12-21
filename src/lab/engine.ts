import type { Balance, Decision, LedgerEntry, Simulation, Week } from './types'

function cents(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError('Expected nonnegative safe integer cents')
  }
  return value
}

function validateDecision(input: Decision, expectedWeek: number): Decision {
  const fields = ['week', 'withdraw', 'spend', 'save']
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== fields.length ||
    !fields.every((key) => Object.hasOwn(input, key))
  ) {
    throw new TypeError('Expected week, withdraw, spend and save')
  }
  const { week, withdraw, spend, save } = input
  if (week !== expectedWeek)
    throw new RangeError(`Expected week ${expectedWeek}`)
  return {
    week,
    withdraw: cents(withdraw),
    spend: cents(spend),
    save: cents(save),
  }
}

function settle(
  opening: Balance,
  event: Week,
  decision: Decision,
): LedgerEntry {
  const income = cents(event.income)
  const essentials = cents(event.essentials)
  const unexpected = cents(event.unexpected)
  const { withdraw, spend, save } = decision
  if (withdraw > opening.savings) throw new RangeError('Insufficient savings')
  let cash = cents(opening.cash + income + withdraw)

  // Unpaid bills carry forward at face value. Only actual payments reduce cash.
  function pay(due: number) {
    const paid = Math.min(cash, due)
    cash -= paid
    return paid
  }
  const deferredPaid = pay(opening.deferred)
  const essentialsPaid = pay(essentials)
  const unexpectedPaid = pay(unexpected)
  const deferred = cents(
    opening.deferred -
      deferredPaid +
      (essentials - essentialsPaid) +
      (unexpected - unexpectedPaid),
  )

  if (spend > cash || save > cash - spend)
    throw new RangeError('Insufficient cash')
  const closing = {
    cash: cash - spend - save,
    savings: cents(opening.savings - withdraw + save),
    deferred,
  }
  return {
    ...decision,
    income,
    essentials,
    unexpected,
    opening,
    deferredPaid,
    essentialsPaid,
    unexpectedPaid,
    closing,
  }
}

// Replay from zero. Each consecutive decision consumes exactly one scheduled week.
// A shorter history previews progress. Completion does not forgive outstanding bills.
export function simulate(
  scenario: readonly Week[],
  decisions: readonly Decision[],
): Simulation {
  if (
    !Array.isArray(scenario) ||
    !scenario.length ||
    !Array.isArray(decisions) ||
    decisions.length > scenario.length
  )
    throw new RangeError('Invalid scenario or history length')
  const ledger: LedgerEntry[] = []
  let balance: Balance = { cash: 0, savings: 0, deferred: 0 }
  for (let i = 0; i < decisions.length; i++) {
    const entry = settle(
      balance,
      scenario[i],
      validateDecision(decisions[i], i + 1),
    )
    ledger.push(entry)
    balance = entry.closing
  }
  return { ledger, balance, complete: decisions.length === scenario.length }
}
