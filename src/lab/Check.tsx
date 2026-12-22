import { emptyAnswers, type Answers } from './insights'
import { useState } from 'react'
import { scenarios } from './scenarios'
const concepts: [string, string, string, string][] = [
  [
    'What helps cover a smaller paycheck?',
    'Carry cash forward',
    'Spend all available cash',
    'Cash left over can cover next week’s bills.',
  ],
  [
    'What happens in a week without tutoring income?',
    'Essentials disappear',
    'Earlier earnings can cover essentials',
    'Bills can come due even without income.',
  ],
  [
    'Which cost can vary despite steady pay?',
    'Transport',
    'The stated fixed paycheck',
    'A repair changes your expenses.',
  ],
  [
    'Which amount can you budget after $25 is withheld from $180?',
    '$180',
    '$155',
    'Subtract withholding from gross pay.',
  ],
  [
    'What belongs in a car budget besides loan payments?',
    'Fuel and insurance',
    'Nothing else',
    'Ownership includes operating costs.',
  ],
  [
    'If $10 of a $25 payment covers interest, how much reduces principal?',
    '$25',
    '$15',
    'Interest takes part of the payment.',
  ],
  [
    'Which deposit creates a future repayment obligation?',
    'Student loan',
    'Job earnings',
    'Borrowed money comes with a repayment obligation.',
  ],
  [
    'Can you spend the security deposit while the landlord holds it?',
    'Yes',
    'No',
    'It is unavailable during this exercise.',
  ],
  [
    'Which is available for an urgent bill today?',
    'Existing cash savings',
    'A future paycheck',
    'Withdraw existing savings to cover a shortfall.',
  ],
  [
    'How much do four $40 installments cost altogether?',
    '$40',
    '$160',
    'All four payments count.',
  ],
  [
    'How much per week reaches $200 in four equal deposits?',
    '$50',
    '$25',
    'Divide the target by four.',
  ],
]
export function Check({
  scenario,
  before,
  setBefore,
  after,
}: {
  scenario: number
  before: Answers
  setBefore: (a: Answers) => void
  after: boolean
}) {
  const [answers, setAnswers] = useState(emptyAnswers)
  const current = after ? answers : before
  const [q, a, b, why] = concepts[scenario]
  const questions = [
    { q, a, b, why, key: scenario % 2 },
    {
      q: after
        ? 'You have $85 and owe $55. How much can you spend after bills?'
        : 'You have $70 and owe $50. How much can you spend after bills?',
      a: after ? '$30' : '$50',
      b: after ? '$55' : '$20',
      why: 'Subtract bills from available cash.',
      key: after ? 0 : 1,
    },
    {
      q: after
        ? 'A $45 bill meets $30 cash and $15 untouched savings. What carries over without a withdrawal?'
        : 'You have $20 cash and $10 in savings. A $30 bill arrives. What covers it in full?',
      a: after ? '$0' : 'Withdraw $10',
      b: after ? '$15' : 'Leave savings untouched',
      why: 'Savings only pay bills when withdrawn.',
      key: after ? 1 : 0,
    },
  ]
  const score = (values: Answers, post: boolean) =>
    values.filter((v, i) => v === [scenario % 2, post ? 0 : 1, post ? 1 : 0][i])
      .length
  const ready = after && !answers.includes(null)
  const baseline = score(before, false),
    final = score(answers, true)
  return (
    <details open={after} className="card mt-5">
      <summary className="cursor-pointer font-semibold">
        {after ? 'After practice' : 'Before practice'} · 3 quick questions
        (optional)
      </summary>
      <p className="my-2 text-sm text-muted">
        {scenarios[scenario].title} · Answers stay on this page.{' '}
        {after ? '' : 'Finish before submitting week 1 to compare scores.'}
      </p>
      {questions.map(({ q, a, b, why, key }, i) => (
        <fieldset key={i} className="my-4">
          <legend className="font-medium">{q}</legend>
          {[a, b].map((option, j) => (
            <label className="mr-5 inline-flex items-center gap-2 py-2" key={j}>
              <input
                type="radio"
                name={'check' + i}
                checked={current[i] === j}
                disabled={ready}
                onChange={() => {
                  const next = [...current]
                  next[i] = j
                  ;(after ? setAnswers : setBefore)(next)
                }}
              />
              {option}
            </label>
          ))}
          {ready && (
            <p className="text-sm text-forest">
              {answers[i] === key
                ? 'Correct.'
                : 'Answer — ' + [a, b][key] + '.'}{' '}
              {why}
            </p>
          )}
        </fieldset>
      ))}
      {ready && (
        <p role="status" className="rounded-xl bg-mint p-4">
          {before.includes(null)
            ? 'No complete baseline. '
            : 'Before ' + baseline + '/3 · '}
          After {final}/3
          {!before.includes(null) &&
            ' · Change ' + (final > baseline ? '+' : '') + (final - baseline)}
          . These practice scores alone cannot establish learning gains.
        </p>
      )}
    </details>
  )
}
