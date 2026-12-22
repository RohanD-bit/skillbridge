// All monetary fields represent integer cents.
export interface Week {
  readonly income: number
  readonly essentials: number
  readonly unexpected: number
}

export interface Decision {
  readonly week: number
  readonly withdraw: number
  readonly spend: number
  readonly save: number
}

export interface Balance {
  readonly cash: number
  readonly savings: number
  readonly deferred: number
}

export interface LedgerEntry extends Week, Decision {
  readonly opening: Balance
  readonly deferredPaid: number
  readonly essentialsPaid: number
  readonly unexpectedPaid: number
  readonly closing: Balance
}

export interface Simulation {
  readonly ledger: readonly LedgerEntry[]
  readonly balance: Balance
  readonly complete: boolean
}
