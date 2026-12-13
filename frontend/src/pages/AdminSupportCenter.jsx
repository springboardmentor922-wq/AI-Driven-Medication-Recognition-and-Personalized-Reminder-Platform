import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LifeBuoy,
  LoaderCircle,
  MessageSquareText,
  RefreshCw,
  Search,
  Send,
  Ticket,
  UserRound,
  X,
} from 'lucide-react'

import api from '../services/api'
import './AdminSupportCenter.css'

const PAGE_SIZE = 10

const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const readable = (value) =>
  (value || '').replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())

const getError = (error) =>
  error.response?.data?.detail ||
  error.message ||
  'Something went wrong. Please try again.'

function StatusBadge({ status }) {
  return (
    <span className={`support-status support-status-${status}`}>
      <span />
      {readable(status)}
    </span>
  )
}

function EmptyState({ filtered }) {
  return (
    <div className="support-empty">
      <div><Ticket size={25} /></div>
      <strong>{filtered ? 'No matching tickets' : 'No support tickets yet'}</strong>
      <p>
        {filtered
          ? 'Try another search term or status filter.'
          : 'New requests from patients and caregivers will appear here.'}
      </p>
    </div>
  )
}

export default function AdminSupportCenter() {
  const [tickets, setTickets] = useState([])
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    pages: 0,
  })

  const [statusFilter, setStatusFilter] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [responseText, setResponseText] = useState('')
  const [nextStatus, setNextStatus] = useState('open')

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [success, setSuccess] = useState('')

  const loadTickets = useCallback(async (page = 1, manual = false) => {
    if (manual) setRefreshing(true)
    else setLoading(true)

    setError('')

    try {
      const params = {
        page,
        limit: PAGE_SIZE,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      }

      const result = await api.get('/api/admin/support/tickets', { params })

      setTickets(result.data.items || [])
      setPagination(result.data.pagination || {
        page,
        limit: PAGE_SIZE,
        total: 0,
        pages: 0,
      })
    } catch (err) {
      setError(getError(err))
      setTickets([])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [statusFilter, search])

  useEffect(() => {
    loadTickets(1)
  }, [loadTickets])

  const openTicket = (ticket) => {
    setSelected(ticket)
    setResponseText(ticket.admin_response || '')
    setNextStatus(ticket.status || 'open')
    setActionError('')
    setSuccess('')
  }

  const closeTicket = () => {
    if (saving) return
    setSelected(null)
    setActionError('')
    setSuccess('')
  }

  const saveTicket = async () => {
    if (!selected || saving) return

    if (responseText.trim().length > 5000) {
      setActionError('The response must be 5,000 characters or fewer.')
      return
    }

    setSaving(true)
    setActionError('')
    setSuccess('')

    try {
      const result = await api.patch(
        `/api/admin/support/tickets/${selected.id}`,
        {
          status: nextStatus,
          admin_response: responseText.trim() || null,
        }
      )

      const updated = result.data
      setSelected(updated)
      setResponseText(updated.admin_response || '')
      setNextStatus(updated.status)

      setSuccess('Ticket updated successfully.')
      await loadTickets(pagination.page, true)
    } catch (err) {
      setActionError(getError(err))
    } finally {
      setSaving(false)
    }
  }

  const applySearch = (event) => {
    event.preventDefault()
    setSearch(searchInput.trim())
  }

  const clearSearch = () => {
    setSearchInput('')
    setSearch('')
  }

  const statusCounts = {
    open: tickets.filter((item) => item.status === 'open').length,
    in_progress: tickets.filter((item) => item.status === 'in_progress').length,
    resolved: tickets.filter((item) => item.status === 'resolved').length,
    closed: tickets.filter((item) => item.status === 'closed').length,
  }

  return (
    <div className="support-page">
      <section className="support-welcome">
        <div>
          <div className="support-eyebrow">
            <span />
            CUSTOMER CARE
          </div>
          <h1>Support Center</h1>
          <p>Review requests, respond to users and keep track of resolutions.</p>
        </div>

        <button
          className="support-refresh"
          onClick={() => loadTickets(pagination.page, true)}
          disabled={loading || refreshing}
        >
          <RefreshCw size={16} className={refreshing ? 'support-spin' : ''} />
          Refresh tickets
        </button>
      </section>

      {error && (
        <div className="support-alert support-alert-error">
          <AlertCircle size={17} />
          <span>{error}</span>
          <button onClick={() => loadTickets(1)}>Retry</button>
        </div>
      )}

      <section className="support-stats">
        <article>
          <div className="support-stat-icon total"><Ticket size={19} /></div>
          <span>Total matching tickets</span>
          <strong>{pagination.total.toLocaleString('en-IN')}</strong>
        </article>
        <article>
          <div className="support-stat-icon open"><Clock3 size={19} /></div>
          <span>Open on this page</span>
          <strong>{statusCounts.open}</strong>
        </article>
        <article>
          <div className="support-stat-icon progress"><RefreshCw size={19} /></div>
          <span>In progress on this page</span>
          <strong>{statusCounts.in_progress}</strong>
        </article>
        <article>
          <div className="support-stat-icon resolved"><Check size={19} /></div>
          <span>Resolved on this page</span>
          <strong>{statusCounts.resolved}</strong>
        </article>
      </section>

      <section className="support-panel">
        <div className="support-panel-heading">
          <div>
            <h2>Ticket inbox</h2>
            <p>Search requests and manage their progress.</p>
          </div>
          <span className="support-results">{pagination.total} results</span>
        </div>

        <form className="support-filters" onSubmit={applySearch}>
          <label className="support-search">
            <Search size={17} />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search subject, description or email..."
            />
            {searchInput && (
              <button type="button" onClick={clearSearch} aria-label="Clear search">
                <X size={15} />
              </button>
            )}
          </label>

          <label className="support-select">
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter tickets by status"
            >
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
            <ChevronDown size={15} />
          </label>

          <button type="submit" className="support-search-button">
            Search
          </button>
        </form>

        {loading ? (
          <div className="support-loading">
            <LoaderCircle size={24} className="support-spin" />
            Loading support tickets...
          </div>
        ) : tickets.length === 0 ? (
          <EmptyState filtered={Boolean(search || statusFilter)} />
        ) : (
          <div className="support-table-wrap">
            <table className="support-table">
              <thead>
                <tr>
                  <th>REQUEST</th>
                  <th>SUBMITTED BY</th>
                  <th>CATEGORY</th>
                  <th>PRIORITY</th>
                  <th>STATUS</th>
                  <th>DATE</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((ticket) => (
                  <tr key={ticket.id}>
                    <td>
                      <div className="support-request-cell">
                        <strong>{ticket.subject}</strong>
                        <small>Ticket #{ticket.id}</small>
                      </div>
                    </td>
                    <td>
                      <div className="support-user-cell">
                        <UserRound size={15} />
                        <span>{ticket.user_email || `User #${ticket.user_id}`}</span>
                      </div>
                    </td>
                    <td>{readable(ticket.category)}</td>
                    <td>
                      <span className={`support-priority priority-${ticket.priority}`}>
                        {readable(ticket.priority)}
                      </span>
                    </td>
                    <td><StatusBadge status={ticket.status} /></td>
                    <td>{formatDate(ticket.created_at)}</td>
                    <td>
                      <button
                        className="support-view-button"
                        onClick={() => openTicket(ticket)}
                      >
                        <MessageSquareText size={14} /> Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="support-pagination">
          <span>
            Showing {pagination.total === 0 ? 0 : ((pagination.page - 1) * pagination.limit) + 1}
            –{Math.min(pagination.page * pagination.limit, pagination.total)}
            {' '}of {pagination.total}
          </span>
          <div>
            <button
              onClick={() => loadTickets(pagination.page - 1)}
              disabled={pagination.page <= 1 || loading}
              aria-label="Previous page"
            >
              <ChevronLeft size={17} />
            </button>
            <strong>{pagination.page} / {Math.max(pagination.pages, 1)}</strong>
            <button
              onClick={() => loadTickets(pagination.page + 1)}
              disabled={pagination.page >= pagination.pages || loading}
              aria-label="Next page"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>

      {selected && (
        <div className="support-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeTicket()
        }}>
          <section className="support-ticket-modal">
            <header className="support-modal-header">
              <div>
                <span className="support-eyebrow">TICKET #{selected.id}</span>
                <h2>Review request</h2>
              </div>
              <button onClick={closeTicket} disabled={saving} aria-label="Close ticket">
                <X size={20} />
              </button>
            </header>

            <div className="support-ticket-meta">
              <div>
                <span>Submitted by</span>
                <strong>{selected.user_email || `User #${selected.user_id}`}</strong>
              </div>
              <div>
                <span>Submitted</span>
                <strong>{formatDate(selected.created_at)}</strong>
              </div>
              <div>
                <span>Category / Priority</span>
                <strong>{readable(selected.category)} · {readable(selected.priority)}</strong>
              </div>
            </div>

            <div className="support-ticket-description">
              <span>SUBJECT</span>
              <h3>{selected.subject}</h3>
              <span>DESCRIPTION</span>
              <p>{selected.description}</p>
            </div>

            {selected.admin_response && (
              <div className="support-previous-response">
                <span>PREVIOUS ADMIN RESPONSE</span>
                <p>{selected.admin_response}</p>
                {selected.responded_at && (
                  <small>Responded {formatDate(selected.responded_at)}</small>
                )}
              </div>
            )}

            <div className="support-edit-fields">
              <label>
                Ticket status
                <select
                  value={nextStatus}
                  onChange={(event) => setNextStatus(event.target.value)}
                  disabled={saving}
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </label>

              <label>
                Your response
                <textarea
                  value={responseText}
                  onChange={(event) => setResponseText(event.target.value)}
                  placeholder="Write a helpful response to the user..."
                  rows={5}
                  maxLength={5000}
                  disabled={saving}
                />
                <small>{responseText.length}/5000 characters</small>
              </label>
            </div>

            {actionError && (
              <div className="support-alert support-alert-error">
                <AlertCircle size={16} /> {actionError}
              </div>
            )}

            {success && (
              <div className="support-alert support-alert-success">
                <Check size={16} /> {success}
              </div>
            )}

            <footer className="support-modal-actions">
              <button className="support-cancel-button" onClick={closeTicket} disabled={saving}>
                Close
              </button>
              <button className="support-save-button" onClick={saveTicket} disabled={saving}>
                {saving
                  ? <><LoaderCircle size={16} className="support-spin" /> Saving...</>
                  : <><Send size={15} /> Save changes</>}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}
