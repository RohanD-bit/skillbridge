import { fireEvent, render, screen, within } from '@testing-library/react'
import { it, expect } from 'vitest'
import LabPage from './LabPage'

function enter(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}
function finish() {
  fireEvent.click(screen.getByRole('button'))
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
  enter(/Withdraw/, '40.02')
  expect(screen.getByRole('alert').textContent).toMatch(/Withdraw only/)
  enter(/Withdraw/, '40.01')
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
