import { useEffect, useRef, useState } from 'react'
import { Activity, ClipboardList, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router'
import { fetchGitHubStatus } from './service-status.js'
import { statuses } from './tasks.js'

const statusTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function AnalyticsPage({ taskCount, counts, showSamples }) {
  const completed = counts.Done
  const completion = taskCount ? Math.round(completed / taskCount * 100) : 0

  return (
    <>
      <h1 tabIndex={-1}>Analytics</h1>
      <p className="page-description">Track the status of tasks in this workspace. {showSamples && 'Includes sample tasks.'}</p>
      <dl className="metric-grid" aria-label="Task summary">
        <div className="metric"><dt>Total tasks</dt><dd>{taskCount}</dd></div>
        <div className="metric"><dt>Completed tasks</dt><dd>{completed}</dd></div>
        <div className="metric"><dt>Completion rate</dt><dd>{taskCount ? `${completion}%` : '—'}</dd></div>
      </dl>
      <section className="workspace-panel" aria-labelledby="status-breakdown">
        <h2 id="status-breakdown">Tasks by status</h2>
        {taskCount ? (
          <ul className="status-breakdown">
            {statuses.map((status) => (
              <li key={status} data-status={status}>
                <div><span>{status}</span><span>{counts[status]} of {taskCount}</span></div>
                <progress className="visually-hidden" aria-label={`${status} tasks`} value={counts[status]} max={taskCount} />
                <div className="status-track" aria-hidden="true">
                  <span style={{ '--fraction': counts[status] / taskCount }} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty-state">
            <ClipboardList size={27} aria-hidden="true" />
            <p>No tasks to analyze yet.</p>
            <Link to="/tasks">Go to Tasks</Link>
          </div>
        )}
      </section>
    </>
  )
}

function GitHubStatusPanel() {
  const [request, setRequest] = useState({ state: 'idle' })
  const pending = useRef(null)

  useEffect(() => () => pending.current?.abort(), [])

  async function checkStatus() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setRequest({ state: 'loading' })

    try {
      const status = await fetchGitHubStatus(controller.signal)
      if (!controller.signal.aborted) setRequest({ state: 'ready', status })
    } catch {
      if (!controller.signal.aborted) setRequest({ state: 'error' })
    } finally {
      pending.current = null
    }
  }

  return (
    <section className="workspace-panel" aria-labelledby="github-status-heading">
      <div className="panel-heading">
        <span className="panel-icon"><Activity size={21} aria-hidden="true" /></span>
        <div>
          <h2 id="github-status-heading">GitHub service status</h2>
          <p>Check GitHub’s public service health.</p>
        </div>
      </div>
      <div className="service-result" role="status">
        {request.state === 'loading' && <p className="service-loading"><LoaderCircle size={17} aria-hidden="true" /> Checking GitHub status…</p>}
        {request.state === 'error' && <p>Couldn’t load GitHub status. Try again in a moment.</p>}
        {request.state === 'ready' && (
          <>
            <p className="service-description">
              <span className="service-dot" data-indicator={request.status.indicator} aria-hidden="true" />
              {request.status.description}
            </p>
            <p>Updated by GitHub <time dateTime={request.status.updatedAt}>{statusTimeFormat.format(new Date(request.status.updatedAt))}</time></p>
          </>
        )}
      </div>
      <div className="panel-actions">
        <button className="button secondary" type="button" onClick={checkStatus} aria-disabled={request.state === 'loading'}>
          {request.state === 'error' ? 'Retry status check' : 'Check status'}
        </button>
        <a href="https://www.githubstatus.com/" referrerPolicy="no-referrer">View GitHub status page</a>
      </div>
    </section>
  )
}

export function SettingsPage({ showSamples, onSamplePreferenceChange, preferenceSaved }) {
  return (
    <>
      <h1 tabIndex={-1}>Settings</h1>
      <p className="page-description">Manage this browser’s workspace preferences.</p>
      <div className="settings-panels">
        <section className="workspace-panel" aria-labelledby="preferences-heading">
          <h2 id="preferences-heading">Workspace preferences</h2>
          <label className="preference-row">
            <span className="preference-copy">
              <span id="sample-preference-label">Show sample tasks</span>
              <span id="sample-preference-description">Include example tasks in Tasks and Analytics on this browser.</span>
            </span>
            <input type="checkbox" checked={showSamples} onChange={(event) => onSamplePreferenceChange(event.target.checked)} aria-labelledby="sample-preference-label" aria-describedby="sample-preference-description" />
            <span className="preference-switch" aria-hidden="true" />
          </label>
          {!preferenceSaved && <p className="preference-error" role="status">This preference could not be saved and may reset on reload.</p>}
        </section>
        <GitHubStatusPanel />
      </div>
    </>
  )
}

export function NotFoundPage() {
  return (
    <>
      <h1 tabIndex={-1}>Page not found</h1>
      <p className="page-description">This workspace page does not exist.</p>
      <Link to="/tasks">Go to Tasks</Link>
    </>
  )
}
