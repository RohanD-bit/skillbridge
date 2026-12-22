import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, it, expect, vi } from 'vitest'
import LabRoute from './LabRoute'
import { fresh, readRuns, type Saved } from '../lab/storage'
const mock = vi.hoisted(() => ({ owner: 'one', rpc: vi.fn() }))
vi.mock('../lib/supabase', () => ({ supabase: { rpc: mock.rpc } }))
vi.mock('../auth/auth-context', () => ({
  useAuth: () => ({ user: mock.owner ? { id: mock.owner } : null }),
}))
const page = <LabRoute initial={0} explicit={false} />
beforeEach(() => {
  mock.owner = 'one'
  const rows = new Map<string, Saved[]>()
  mock.rpc.mockReset().mockImplementation((name, p) => {
    const runs = rows.get(p.p_owner) ?? []
    if (name === 'skillbridge_lab_load')
      return { abortSignal: async () => ({ data: runs }) }
    if (name !== 'skillbridge_lab_save') throw Error()
    const revision = p.p_revision + 1
    rows.set(p.p_owner, [
      { ...p.p_data, id: p.p_id, revision, updated: new Date().toISOString() },
      ...runs.filter((r) => r.id !== p.p_id),
    ])
    return Promise.resolve({ data: revision })
  })
})
it('resumes completed weeks and quiz answers after remount and resets on user change', async () => {
  const first = render(page)
  fireEvent.click(await screen.findByText(/Before practice/))
  fireEvent.click(screen.getByLabelText('Carry cash forward'))
  await screen.findByText('Saved to your account')
  fireEvent.change(screen.getByLabelText('Optional spending'), {
    target: { value: '20' },
  })
  fireEvent.change(screen.getByLabelText('Deposit into savings'), {
    target: { value: '30' },
  })
  fireEvent.click(screen.getByText('Finish week 1'))
  await screen.findByText('Saved to your account')
  expect(mock.rpc.mock.calls[2][1]).toMatchObject({
    p_owner: 'one',
    p_revision: 1,
    p_data: {
      history: [{ week: 1, withdraw: 0, spend: 2000, save: 3000 }],
      before: [0, null, null],
    },
  })
  first.unmount()
  const second = render(page)
  await screen.findByText('Week 2 paycheck')
  expect(
    screen.getByText('Available savings').nextElementSibling?.textContent,
  ).toBe('$30.00')
  mock.owner = 'two'
  second.rerender(<LabRoute initial={0} explicit={false} />)
  expect(screen.queryByText('Week 2 paycheck')).toBeNull()
  await screen.findByText('Week 1 paycheck')
})
it('blocks additional changes and retries the same request after a lost response', async () => {
  render(page)
  const button = await screen.findByText('Finish week 1')
  mock.rpc.mockRejectedValueOnce(new Error())
  fireEvent.click(button)
  await screen.findByText('Retry save')
  expect(screen.getByText('Finish week 2').closest('fieldset')?.disabled).toBe(
    true,
  )
  fireEvent.click(screen.getByText('Retry save'))
  await screen.findByText('Saved to your account')
  expect(mock.rpc.mock.calls[1]).toEqual(mock.rpc.mock.calls[2])
})
it('keeps guest practice off the server', () => {
  mock.owner = ''
  render(page)
  fireEvent.click(screen.getByText('Finish week 1'))
  expect(mock.rpc).not.toHaveBeenCalled()
})
it('restores optional notes only after explicit save and compares a replay', async () => {
  const first = render(page)
  await screen.findByText('Week 1 paycheck')
  for (const label of [
    'Finish week 1',
    'Finish week 2',
    'Finish week 3',
    'See results',
  ]) {
    fireEvent.click(screen.getByText(label))
    await screen.findByText('Saved to your account')
  }
  fireEvent.change(screen.getByLabelText(/What will you try/), {
    target: { value: 'Save first' },
  })
  fireEvent.click(screen.getByLabelText('Carry cash forward'))
  await screen.findByText('Saved to your account')
  expect(mock.rpc.mock.calls.at(-1)?.[1].p_data.note).toBe('')
  fireEvent.click(screen.getByText('Save reflection'))
  await screen.findByText('Saved to your account')
  first.unmount()
  render(page)
  await screen.findByDisplayValue('Save first')
  expect(screen.getByLabelText('Carry cash forward')).toHaveProperty(
    'checked',
    true,
  )
  fireEvent.click(screen.getByText('Replay and compare'))
  for (const label of [
    'Finish week 1',
    'Finish week 2',
    'Finish week 3',
    'See results',
  ]) {
    fireEvent.click(screen.getByText(label))
    await screen.findByText('Saved to your account')
  }
  expect(screen.getByText('Previous run')).toBeTruthy()
})
it('rejects invalid saved balances and answers before rendering', () => {
  const row = { ...fresh(0), revision: 1, updated: new Date().toISOString() }
  expect(() => readRuns([{ ...row, before: [2, 1, 1] }])).toThrow()
  expect(() =>
    readRuns([
      { ...row, history: [{ week: 1, save: 0, withdraw: 100, spend: 0 }] },
    ]),
  ).toThrow()
})

it('keeps all eleven scenarios available and resumes saved progress when switching back', async () => {
  render(page)
  fireEvent.click(await screen.findByText('Finish week 1'))
  await screen.findByText('Saved to your account')
  expect(screen.queryByText('Start a new run')).toBeNull()
  expect(
    screen.getByLabelText('Choose a scenario').querySelectorAll('option'),
  ).toHaveLength(11)
  fireEvent.change(screen.getByLabelText('Choose a scenario'), {
    target: { value: '10' },
  })
  expect(screen.getByText('Week 1 paycheck')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Choose a scenario'), {
    target: { value: '0' },
  })
  expect(screen.getByText('Week 2 paycheck')).toBeTruthy()
  expect(mock.rpc).toHaveBeenCalledTimes(2)
})
