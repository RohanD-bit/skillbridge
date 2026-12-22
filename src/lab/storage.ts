import type { Decision } from './types'
import { simulate } from './engine'
import { scenarios } from './scenarios'
import { emptyAnswers, type Answers } from './insights'

export interface Progress {
  scenario: number
  history: Decision[]
  before: Answers
  after: Answers
  note: string
}
export interface Saved extends Progress {
  id: string
  revision: number
  updated: string
}
export interface AccountLab {
  current: Saved
  previous?: Saved
  busy: boolean
  save: (data: Progress) => void
  choose: (scenario: number) => void
  start: (scenario: number) => void
}
export function fresh(scenario: number): Saved {
  return {
    id: crypto.randomUUID(),
    revision: 0,
    updated: '',
    scenario,
    history: [],
    before: emptyAnswers(),
    after: emptyAnswers(),
    note: '',
  }
}
export function readRuns(data: unknown): Saved[] {
  if (!Array.isArray(data)) throw Error('Missing history')
  return data.map((r: Saved) => {
    if (
      !r ||
      typeof r.id !== 'string' ||
      !Number.isInteger(r.revision) ||
      r.revision < 1 ||
      !Number.isInteger(r.scenario) ||
      !scenarios[r.scenario] ||
      typeof r.note !== 'string' ||
      !Number.isFinite(Date.parse(r.updated)) ||
      ![r.before, r.after].every(
        (a) =>
          Array.isArray(a) &&
          a.length === 3 &&
          a.every((v) => v === null || v === 1 || v === 0),
      )
    )
      throw Error('Invalid run')
    simulate(scenarios[r.scenario].weeks, r.history)
    return r
  })
}
export function score(scenario: number, values: Answers, post: boolean) {
  return values.filter(
    (v, i) => v === [scenario % 2, post ? 0 : 1, post ? 1 : 0][i],
  ).length
}
