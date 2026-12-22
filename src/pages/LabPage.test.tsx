import {
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from '@testing-library/react'
import { it, expect } from 'vitest'
import LabPage from './LabPage'

function enter(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}
function finish() {
  fireEvent.click(
    screen.getByRole('button', {
      name: /Finish week|See results|Replay and compare/,
    }),
  )
}

it('blocks invalid and unavailable money and previews exact cents', () => {
  render(<LabPage />)
  for (const amount of ['-1', '0.001', '2e1', '60.01']) {
    enter(/Optional spending/, amount)
    expect(screen.getByRole('alert')).toBeTruthy()
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(
      true,
    )
  }
  enter(/Optional spending/, '19.99')
  expect(screen.getByText('$40.01')).toBeTruthy()
  enter(/Deposit/, '40.01')
  finish()
  expect(screen.getByText(/Surprise expense/)).toBeTruthy()
  enter(/Withdraw from savings/, '40.02')
  expect(screen.getByRole('alert').textContent).toMatch(/Withdraw only/)
  enter(/Withdraw from savings/, '40.01')
  expect(screen.getByText('$9.99')).toBeTruthy()
  finish()
  expect(screen.getByText('Week 2 · $0.00 cash · $9.99 owed')).toBeTruthy()
})

it('compares the timing of two purchases using completed runs', () => {
  render(<LabPage />)
  for (const early of [true, false]) {
    if (!early) finish()
    if (early) enter(/Optional spending/, '30')
    enter(/Deposit/, '10')
    finish()
    finish()
    if (!early) enter(/Optional spending/, '30')
    enter(/Deposit/, '40')
    finish()
    enter(/Deposit/, '50')
    finish()
    expect(screen.getByText('Your four-week results')).toBeTruthy()
  }
  for (const [title, peak] of [
    ['Previous run', '$30.00'],
    ['This run', '$0.00'],
  ]) {
    const section = within(screen.getByText(title).closest('section')!)
    expect(section.getByText('Savings').nextElementSibling?.textContent).toBe(
      '$100.00',
    )
    expect(
      section.getByText('Most owed at week end').nextElementSibling
        ?.textContent,
    ).toBe(peak)
  }
})

it('explains the exact gap and preserves the scenario on replay', async () => {
  render(<LabPage />)
  enter(/Choose a scenario/, '1')
  enter(/Deposit/, '115')
  finish()
  finish()
  expect(screen.getByText(/laptop repair/)).toBeTruthy()
  finish()
  finish()
  expect(screen.getByText(/largest shortfall/).textContent).toContain(
    'Week 3 ended with $60.00 unpaid',
  )
  expect(screen.getByText(/largest shortfall/).textContent).toContain(
    'Withdrawing $60.00 more from savings that week would have reduced it to $0.00',
  )
  expect(screen.getByText('Weekly balances')).toBeTruthy()
  enter(/What will you try/, 'Plan ahead')
  finish()
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: 'Tutoring during exams' })).toBe(
      document.activeElement,
    ),
  )
  expect(screen.getByLabelText('Choose a scenario')).toHaveProperty(
    'value',
    '1',
  )
  for (let i = 0; i < 4; i++) finish()
  expect(screen.getByText('Previous run')).toBeTruthy()
  expect(screen.getByLabelText(/What will you try/)).toHaveProperty('value', '')
  enter(/Choose a scenario/, '0')
  expect(screen.getByLabelText(/Choose a scenario/)).toBeTruthy()
  expect(screen.queryByText('Weekly balances')).toBeNull()
})
it('shows outstanding final repair costs even when savings cannot cover them', () => {
  render(<LabPage />)
  enter(/Choose a scenario/, '2')
  enter(/Optional spending/, '39.99')
  enter(/Deposit/, '0.01')
  for (let i = 0; i < 4; i++) finish()
  expect(screen.getByText(/largest shortfall/).textContent).toContain(
    'Week 4 ended with $15.00 unpaid',
  )
  expect(screen.getByText(/largest shortfall/).textContent).toContain(
    'you needed $14.99 more',
  )
})

it('advances with an explicit zero withdrawal, $20 spent and $30 saved', () => {
  render(<LabPage />)
  screen
    .getByRole('button', { name: 'Finish week 1' })
    .closest('form')!
    .addEventListener('submit', (event) => {
      event.preventDefault()
      event.stopPropagation()
    })
  enter(/Withdraw from savings/, '0')
  enter(/Optional spending/, '20')
  enter(/Deposit/, '30')
  finish()
  expect(screen.getByText('Week 2 paycheck')).toBeTruthy()
  expect(
    screen.getAllByText('Starting cash')[0].nextElementSibling?.textContent,
  ).toBe('$10.00')
  expect(
    screen.getByText('Available savings').nextElementSibling?.textContent,
  ).toBe('$30.00')
})

it('scores both checks and replays a changed choice without touching the original', () => {
  render(<LabPage />)
  fireEvent.click(screen.getByText(/Before practice/))
  for (const answer of ['Carry cash forward', '$20', 'Withdraw $10'])
    fireEvent.click(screen.getByLabelText(answer))
  for (const [w, s, d] of [
    [0, 20, 30],
    [30, 0, 0],
    [0, 20, 40],
    [0, 10, 30],
  ]) {
    enter(/Withdraw from savings/, String(w))
    enter(/Optional spending/, String(s))
    enter(/Deposit into savings/, String(d))
    finish()
  }
  for (const answer of ['Carry cash forward', '$30', '$15'])
    fireEvent.click(screen.getByLabelText(answer))
  expect(screen.getByText(/Before 3\/3 · After 3\/3/)).toBeTruthy()
  enter(/Alternative spend/, '10')
  expect(
    screen.getByText(/Largest unpaid balance changes from \$10.00 to \$0.00/),
  ).toBeTruthy()
  expect(screen.getByText('Final cash').parentElement?.textContent).toBe(
    'Final cash$10.00$20.00',
  )
  expect(screen.getByText('Final savings').parentElement?.textContent).toBe(
    'Final savings$70.00$70.00',
  )
  enter(/Alternative save/, '20')
  expect(screen.getByRole('alert').textContent).toMatch(
    /Week 2 needs more savings/,
  )
  expect(
    screen
      .getByRole('link', { name: /Explore budgeting/ })
      .getAttribute('href'),
  ).toBe('/resources?topic=budgeting')
})
