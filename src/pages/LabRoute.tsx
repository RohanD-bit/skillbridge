import { useEffect, useState, useRef } from 'react'
import { useAuth } from '../auth/auth-context'
import { supabase } from '../lib/supabase'
import {
  fresh,
  readRuns,
  score,
  type Saved,
  type Progress,
} from '../lab/storage'
import { scenarios } from '../lab/scenarios'
import { simulate } from '../lab/engine'
import { metrics } from '../lab/insights'
import LabPage from './LabPage'

export default function LabRoute({
  initial,
  explicit,
}: {
  initial: number
  explicit: boolean
}) {
  const { user, loading, sessionError } = useAuth()
  if (loading) return <p role="status">Checking your account…</p>
  if (!user || !supabase || sessionError)
    return (
      <>
        <p className="mb-4 text-center">
          Guest practice · Progress clears on refresh. Sign in to save.
        </p>
        <LabPage initial={initial} />
      </>
    )
  return (
    <Workspace
      key={user.id}
      owner={user.id}
      initial={scenarios[initial] ? initial : 0}
      explicit={explicit}
    />
  )
}
type Pending = { data: Progress; request: string }
function Workspace({
  owner,
  initial,
  explicit,
}: {
  owner: string
  initial: number
  explicit: boolean
}) {
  const [runs, setRuns] = useState<Saved[]>([])
  const [current, setCurrent] = useState<Saved>()
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<Pending>()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const { data, error } = await supabase!
          .rpc('skillbridge_lab_load', { p_owner: owner })
          .abortSignal(controller.signal)
        if (error) throw error
        const rows = readRuns(data)
        if (controller.signal.aborted) return
        setRuns(rows)
        setCurrent(
          rows.find((r) => !explicit || r.scenario === initial) ??
            fresh(initial),
        )
      } catch {
        if (!controller.signal.aborted)
          setError(
            'Could not load saved runs. Check your connection and retry.',
          )
      }
    }
    void load()
    return () => controller.abort()
  }, [owner, initial, explicit, attempt])
  useEffect(() => {
    if (!pending) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [pending])
  async function write(job: Pending) {
    if (!current || lock.current) return
    lock.current = true
    setPending(job)
    setBusy(true)
    setError('')
    try {
      const { data, error } = await supabase!.rpc('skillbridge_lab_save', {
        p_owner: owner,
        p_id: current.id,
        p_revision: current.revision,
        p_request: job.request,
        p_data: job.data,
      })
      if (error?.code === 'PT409') {
        setError(
          'Another tab changed this run. Reload to use the saved version. Your latest change was not saved.',
        )
        return
      }
      if (error || data !== current.revision + 1) throw Error()
      const next = {
        ...job.data,
        id: current.id,
        revision: data,
        updated: new Date().toISOString(),
      }
      setCurrent(next)
      setRuns((old) => [next, ...old.filter((r) => r.id !== next.id)])
      setPending(undefined)
    } catch {
      setError('Not saved. Check your connection and retry before refreshing.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  if (!current)
    return error ? (
      <div role="alert">
        {error}{' '}
        <button
          className="underline"
          onClick={() => {
            setError('')
            setAttempt((a) => a + 1)
          }}
        >
          Retry loading
        </button>
      </div>
    ) : (
      <p role="status">Loading your practice history…</p>
    )
  const completed = runs.filter((r) => r.history.length === 4)
  const previous = completed.find(
    (r) => r.scenario === current.scenario && r.id !== current.id,
  )
  const start = (n: number) => setCurrent(fresh(n))
  return (
    <div className="mx-auto max-w-5xl">
      <div className="card mb-5">
        <p role="status" className="font-semibold text-forest">
          {busy
            ? 'Saving…'
            : error
              ? 'Save paused'
              : current.revision
                ? 'Saved to your account'
                : 'Signed in · Saving starts with a quiz answer or a completed week.'}
        </p>
        <p className="text-sm text-muted">
          Wait for confirmation before refreshing. Unfinished week amounts and
          what-if edits are temporary.
        </p>
        {error && (
          <div role="alert">
            {error}{' '}
            {pending && (
              <button className="underline" onClick={() => void write(pending)}>
                Retry save
              </button>
            )}
          </div>
        )}
        <details className="mt-3">
          <summary className="cursor-pointer font-semibold">
            My history · {completed.length} completed of {runs.length} runs
          </summary>
          <div className="mt-3 max-h-64 overflow-auto">
            {runs.map((r) => {
              const run = simulate(scenarios[r.scenario].weeks, r.history)
              return (
                <div key={r.id} className="border-t border-line py-3 text-sm">
                  <strong>{scenarios[r.scenario].title}</strong> ·{' '}
                  {new Date(r.updated).toLocaleString()} · {r.history.length}/4
                  weeks
                  {run.complete && (
                    <p>
                      Bills covered {metrics(run).covered}/4 · Savings $
                      {(run.balance.savings / 100).toFixed(2)}
                      {!r.before.includes(null) &&
                        !r.after.includes(null) &&
                        ' · Quiz ' +
                          score(r.scenario, r.before, false) +
                          '/3 → ' +
                          score(r.scenario, r.after, true) +
                          '/3'}
                    </p>
                  )}
                  <button
                    className="underline"
                    disabled={!!pending || current.id === r.id}
                    onClick={() => setCurrent(r)}
                  >
                    {current.id === r.id
                      ? 'Current run'
                      : run.complete
                        ? 'Review results'
                        : 'Resume run'}
                  </button>
                </div>
              )
            })}
          </div>
        </details>
        <button
          className="mt-3 underline"
          disabled={!!pending}
          onClick={() => start(current.scenario)}
        >
          Start a new run
        </button>
      </div>
      <LabPage
        key={current.id}
        initial={current.scenario}
        account={{
          current,
          previous,
          busy: !!pending,
          start,
          save: (data) => void write({ data, request: crypto.randomUUID() }),
        }}
      />
    </div>
  )
}
