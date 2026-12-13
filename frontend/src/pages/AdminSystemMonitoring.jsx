import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock3,
  Database,
  RefreshCw,
  Server,
  ShieldAlert,
  Timer,
  Workflow,
} from 'lucide-react'

import api from '../services/api'
import './AdminSystemMonitoring.css'

const formatDateTime = (value) => {
  if (!value) return 'Not available'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return 'Not available'

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

const formatUptime = (seconds) => {
  const total = Math.max(0, Number(seconds) || 0)
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const remainingSeconds = Math.floor(total % 60)

  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m ${remainingSeconds}s`
  if (minutes > 0) return `${minutes}m ${remainingSeconds}s`

  return `${remainingSeconds}s`
}

const formatBytes = (bytes) => {
  const value = Number(bytes) || 0

  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`

  return `${(value / (1024 * 1024)).toFixed(2)} MB`
}

const taskResultHex = (value) => {
  if (value === null || value === undefined) return 'Unavailable'

  const numeric = Number(value)

  if (!Number.isFinite(numeric)) return String(value)

  return `0x${(numeric >>> 0).toString(16).toUpperCase().padStart(8, '0')}`
}

function HealthPill({ healthy, label }) {
  return (
    <span className={`monitor-health-pill ${healthy ? 'healthy' : 'degraded'}`}>
      {healthy ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
      {label}
    </span>
  )
}

function MetricCard({ icon: Icon, label, value, detail, tone = 'blue' }) {
  return (
    <article className="monitor-metric-card">
      <div className={`monitor-metric-icon ${tone}`}>
        <Icon size={20} />
      </div>
      <div className="monitor-metric-copy">
        <span>{label}</span>
        <strong>{value}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </article>
  )
}

function DetailRow({ label, value, mono = false }) {
  return (
    <div className="monitor-detail-row">
      <span>{label}</span>
      <strong className={mono ? 'monitor-mono' : ''}>{value ?? '—'}</strong>
    </div>
  )
}

export default function AdminSystemMonitoring() {
  const [monitoring, setMonitoring] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const loadMonitoring = useCallback(async (manual = false) => {
    if (manual) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }

    setError('')

    try {
      const response = await api.get('/api/admin/system-monitoring')
      setMonitoring(response.data)
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail ||
        requestError.message ||
        'Unable to load system monitoring information.'
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadMonitoring()
  }, [loadMonitoring])

  const apiHealthy = monitoring?.api?.status === 'healthy'
  const databaseHealthy =
    monitoring?.database?.status === 'healthy' &&
    monitoring?.database?.connected === true
  const schedulerHealthy =
    monitoring?.scheduler?.available === true &&
    monitoring?.scheduler?.enabled === true
  const workerHealthy = monitoring?.worker?.status === 'success'

  const scheduler = monitoring?.scheduler
  const worker = monitoring?.worker

  return (
    <div className="monitor-page">
      <section className="monitor-welcome">
        <div>
          <div className="monitor-eyebrow">
            <span />
            PILL SYNC OPERATIONS
          </div>
          <h1>System Monitoring</h1>
          <p>
            Monitor API availability, database connectivity and background
            reminder processing.
          </p>
        </div>

        <button
          className="monitor-refresh-button"
          onClick={() => loadMonitoring(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw
            size={16}
            className={loading || refreshing ? 'monitor-spin' : ''}
          />
          Refresh status
        </button>
      </section>

      {error && (
        <div className="monitor-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button onClick={() => loadMonitoring(true)}>Retry</button>
        </div>
      )}

      {loading && !monitoring ? (
        <div className="monitor-loading">
          <RefreshCw size={23} className="monitor-spin" />
          <span>Loading system health information...</span>
        </div>
      ) : monitoring ? (
        <>
          <section className="monitor-overall">
            <div className="monitor-overall-icon">
              {monitoring.overall_status === 'healthy' ? (
                <Activity size={23} />
              ) : (
                <ShieldAlert size={23} />
              )}
            </div>

            <div className="monitor-overall-copy">
              <span>OVERALL SYSTEM STATUS</span>
              <strong>
                {monitoring.overall_status === 'healthy'
                  ? 'All monitored services operational'
                  : 'System requires attention'}
              </strong>
              <small>
                Last checked: {formatDateTime(monitoring.generated_at)}
              </small>
            </div>

            <HealthPill
              healthy={monitoring.overall_status === 'healthy'}
              label={monitoring.overall_status || 'Unknown'}
            />
          </section>

          <section className="monitor-metrics-grid">
            <MetricCard
              icon={Server}
              label="API service"
              value={apiHealthy ? 'Operational' : 'Attention'}
              detail={`Version ${monitoring.api?.version || '—'}`}
              tone="blue"
            />
            <MetricCard
              icon={Database}
              label="Database"
              value={databaseHealthy ? 'Connected' : 'Unavailable'}
              detail="PostgreSQL connectivity"
              tone="green"
            />
            <MetricCard
              icon={Workflow}
              label="Reminder scheduler"
              value={schedulerHealthy ? 'Enabled' : 'Attention'}
              detail={scheduler?.state || 'State unavailable'}
              tone="violet"
            />
            <MetricCard
              icon={Activity}
              label="Reminder worker"
              value={workerHealthy ? 'Healthy' : 'Attention'}
              detail={worker?.exists ? 'Worker log available' : 'Worker log missing'}
              tone="amber"
            />
          </section>

          <section className="monitor-detail-grid">
            <article className="monitor-panel">
              <div className="monitor-panel-heading">
                <div className="monitor-panel-heading-icon blue">
                  <Server size={18} />
                </div>
                <div>
                  <h2>API & database</h2>
                  <p>Application and storage health</p>
                </div>
              </div>

              <div className="monitor-details">
                <DetailRow
                  label="API status"
                  value={
                    <HealthPill
                      healthy={apiHealthy}
                      label={monitoring.api?.status || 'Unknown'}
                    />
                  }
                />
                <DetailRow
                  label="API version"
                  value={monitoring.api?.version}
                />
                <DetailRow
                  label="API uptime"
                  value={formatUptime(monitoring.api?.uptime_seconds)}
                />
                <DetailRow
                  label="Database"
                  value={
                    <HealthPill
                      healthy={databaseHealthy}
                      label={databaseHealthy ? 'Connected' : 'Disconnected'}
                    />
                  }
                />
              </div>
            </article>

            <article className="monitor-panel">
              <div className="monitor-panel-heading">
                <div className="monitor-panel-heading-icon violet">
                  <Clock3 size={18} />
                </div>
                <div>
                  <h2>Reminder scheduler</h2>
                  <p>Windows Task Scheduler information</p>
                </div>
              </div>

              <div className="monitor-details">
                <DetailRow
                  label="Task name"
                  value={scheduler?.name}
                />
                <DetailRow
                  label="Task state"
                  value={scheduler?.state}
                />
                <DetailRow
                  label="Enabled"
                  value={scheduler?.enabled === true ? 'Yes' : 'No'}
                />
                <DetailRow
                  label="Last run"
                  value={formatDateTime(scheduler?.last_run_time)}
                />
                <DetailRow
                  label="Next run"
                  value={formatDateTime(scheduler?.next_run_time)}
                />
                <DetailRow
                  label="Last task result"
                  value={taskResultHex(scheduler?.last_task_result)}
                  mono
                />
                <DetailRow
                  label="Last task successful"
                  value={
                    scheduler?.last_run_successful === true
                      ? 'Yes'
                      : scheduler?.last_run_successful === false
                        ? 'No'
                        : 'Unknown'
                  }
                />
              </div>

              {scheduler?.last_run_successful === false && (
                <div className="monitor-notice">
                  <AlertCircle size={16} />
                  The latest scheduler result is not marked successful.
                  Check the worker completion log before treating this as a
                  worker failure.
                </div>
              )}
            </article>

            <article className="monitor-panel">
              <div className="monitor-panel-heading">
                <div className="monitor-panel-heading-icon green">
                  <Activity size={18} />
                </div>
                <div>
                  <h2>Worker details</h2>
                  <p>Background reminder processing</p>
                </div>
              </div>

              <div className="monitor-details">
                <DetailRow
                  label="Worker log"
                  value={worker?.exists ? 'Available' : 'Missing'}
                />
                <DetailRow
                  label="Worker status"
                  value={
                    <HealthPill
                      healthy={workerHealthy}
                      label={worker?.status || 'Unknown'}
                    />
                  }
                />
                <DetailRow
                  label="Log file size"
                  value={formatBytes(worker?.size_bytes)}
                />
                <DetailRow
                  label="Log last modified"
                  value={formatDateTime(worker?.last_modified)}
                />
                <DetailRow
                  label="Last successful run"
                  value={formatDateTime(worker?.last_successful_run)}
                />
                <DetailRow
                  label="Last launcher error"
                  value={formatDateTime(worker?.last_launcher_error)}
                />
              </div>
            </article>
          </section>

          <section className="monitor-panel monitor-events-panel">
            <div className="monitor-panel-heading">
              <div className="monitor-panel-heading-icon amber">
                <Timer size={18} />
              </div>
              <div>
                <h2>Recent worker events</h2>
                <p>Latest entries reported by the reminder worker log</p>
              </div>
              <span className="monitor-event-count">
                {(worker?.recent_events || []).length} events
              </span>
            </div>

            {(worker?.recent_events || []).length > 0 ? (
              <div className="monitor-event-list">
                {worker.recent_events.map((event, index) => (
                  <div className="monitor-event" key={`${index}-${event}`}>
                    <span className="monitor-event-dot" />
                    <p>{event}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="monitor-empty">
                No recent worker events were returned.
              </div>
            )}
          </section>

          <div className="monitor-footnote">
            Monitoring data is read from the backend. Refresh to request the
            latest snapshot; this page does not start, stop or modify the
            reminder worker or its scheduled task.
          </div>
        </>
      ) : !error ? (
        <div className="monitor-empty">
          No monitoring information is currently available.
        </div>
      ) : null}
    </div>
  )
}
