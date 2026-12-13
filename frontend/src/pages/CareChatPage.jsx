import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, Check, CheckCheck, LoaderCircle, MessageCircle,
  Send, ShieldCheck, Wifi, WifiOff
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'
import './care-chat.css'

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatDay(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  if (date.toDateString() === new Date().toDateString()) return 'Today'
  return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
}

function initials(name) {
  return (name || 'Care').trim().split(/\s+/).slice(0, 2)
    .map(part => part[0]?.toUpperCase() || '').join('')
}

export default function CareChatPage() {
  const navigate = useNavigate()
  const { user } = useAuth()

  const [conversations, setConversations] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [loadingConversations, setLoadingConversations] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [socketStatus, setSocketStatus] = useState('connecting')
  const [mobileChatOpen, setMobileChatOpen] = useState(false)

  const socketRef = useRef(null)
  const bottomRef = useRef(null)
  const selectedIdRef = useRef(null)
  const pendingSendRef = useRef(null)

  const selectedConversation =
    conversations.find(item => item.id === selectedId) || null

  const loadConversations = useCallback(async () => {
    try {
      const response = await api.get('/api/care-chat/conversations')
      const data = Array.isArray(response.data) ? response.data : []
      setConversations(data)
      setSelectedId(current =>
        current && data.some(item => item.id === current)
          ? current
          : data[0]?.id ?? null
      )
    } catch {
      setError('Unable to load your conversations. Please try again.')
    } finally {
      setLoadingConversations(false)
    }
  }, [])

  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  useEffect(() => {
    selectedIdRef.current = selectedId
  }, [selectedId])

  const loadMessages = useCallback(async (conversationId) => {
    if (!conversationId) return
    setLoadingMessages(true)
    setError('')

    try {
      const response = await api.get(
        `/api/care-chat/conversations/${conversationId}/messages`,
        { params: { limit: 50 } }
      )
      const data = Array.isArray(response.data) ? response.data : []
      setMessages(data.slice().reverse())

      await api.post(`/api/care-chat/conversations/${conversationId}/read`)

      const refreshed = await api.get(
        `/api/care-chat/conversations/${conversationId}/messages`,
        { params: { limit: 50 } }
      )
      setMessages(
        (Array.isArray(refreshed.data) ? refreshed.data : []).slice().reverse()
      )

      setConversations(current => current.map(item =>
        item.id === conversationId ? { ...item, unread_count: 0 } : item
      ))
    } catch {
      setError('Unable to load messages. Please try again.')
    } finally {
      setLoadingMessages(false)
    }
  }, [])

  useEffect(() => {
    if (selectedId) {
      loadMessages(selectedId)
      setMobileChatOpen(true)
    } else {
      setMessages([])
      setMobileChatOpen(false)
    }
  }, [selectedId, loadMessages])

  useEffect(() => {
    if (!selectedId) {
      setSocketStatus('disconnected')
      return undefined
    }

    const token = sessionStorage.getItem('pillsync_token')
    if (!token) {
      setSocketStatus('disconnected')
      return undefined
    }

    const base = (api.defaults.baseURL || window.location.origin).replace(/\/$/, '')
    const wsBase = base.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:')

    let disposed = false
    let reconnectTimer = null

    const connect = () => {
      if (disposed) return

      let socket

      try {
        socket = new WebSocket(
          `${wsBase}/api/care-chat/ws/${selectedId}?token=${encodeURIComponent(token)}`
        )
      } catch {
        setSocketStatus('disconnected')
        reconnectTimer = window.setTimeout(connect, 2000)
        return
      }

      socketRef.current = socket
      setSocketStatus('connecting')

      socket.onopen = () => {
        if (!disposed) setSocketStatus('connected')
      }

      socket.onmessage = async event => {
        let incoming

        try {
          incoming = JSON.parse(event.data)
        } catch {
          return
        }

        if (incoming.type === 'error') {
          setError(incoming.detail || 'A chat error occurred.')

          if (pendingSendRef.current?.conversationId === selectedId) {
            pendingSendRef.current = null
            setSending(false)
          }

          return
        }

        if (incoming.type === 'read') {
          setMessages(current => current.map(message =>
            message.sender_user_id !== incoming.reader_user_id && !message.read_at
              ? { ...message, read_at: incoming.read_at }
              : message
          ))
          return
        }

        if (incoming.type !== 'message') return

        setMessages(current =>
          current.some(message => message.id === incoming.id)
            ? current
            : [...current, incoming]
        )

        setConversations(current => current.map(item =>
          item.id === selectedId
            ? {
                ...item,
                last_message: incoming.content,
                last_message_at: incoming.created_at,
                unread_count: incoming.sender_user_id === user?.id
                  ? item.unread_count
                  : 0
              }
            : item
        ))

        if (incoming.sender_user_id === user?.id) {
          const pending = pendingSendRef.current

          if (
            pending &&
            pending.conversationId === selectedId &&
            pending.content === incoming.content
          ) {
            pendingSendRef.current = null
            setDraft(current => current === pending.content ? '' : current)
            setSending(false)
            setError('')
          }
        } else {
          try {
            await api.post(`/api/care-chat/conversations/${selectedId}/read`)
          } catch {
            // The next conversation refresh can update the read state.
          }
        }
      }

      socket.onerror = () => {
        if (!disposed) setSocketStatus('disconnected')
      }

      socket.onclose = closeEvent => {
        if (socketRef.current === socket) socketRef.current = null

        if (disposed) return

        setSocketStatus('disconnected')

        if (pendingSendRef.current?.conversationId === selectedId) {
          pendingSendRef.current = null
          setSending(false)
          setError(
            'The connection closed before your message was confirmed. Your draft is still here; check the conversation before retrying.'
          )
        }

        if (closeEvent.code !== 1008) {
          reconnectTimer = window.setTimeout(connect, 2000)
        } else {
          setError('Chat connection was rejected. Please sign in again.')
        }
      }
    }

    connect()

    return () => {
      disposed = true

      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer)
      }

      const activeSocket = socketRef.current

      if (activeSocket) {
        activeSocket.onopen = null
        activeSocket.onmessage = null
        activeSocket.onerror = null
        activeSocket.onclose = null
        activeSocket.close()

        if (socketRef.current === activeSocket) {
          socketRef.current = null
        }
      }
    }
  }, [selectedId, user?.id])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = async event => {
    event?.preventDefault()
    const content = draft.trim()

    if (!content || sending || !selectedId) return

    setSending(true)
    setError('')

    let waitingForAcknowledgement = false

    try {
      const socket = socketRef.current

      if (socket?.readyState === WebSocket.OPEN) {
        pendingSendRef.current = {
          content,
          conversationId: selectedId
        }

        socket.send(JSON.stringify({ type: 'message', content }))
        waitingForAcknowledgement = true
      } else {
        const response = await api.post(
          `/api/care-chat/conversations/${selectedId}/messages`,
          { content }
        )
        const saved = response.data

        setMessages(current =>
          current.some(message => message.id === saved.id)
            ? current
            : [...current, saved]
        )

        setConversations(current => current.map(item =>
          item.id === selectedId
            ? {
                ...item,
                last_message: saved.content,
                last_message_at: saved.created_at
              }
            : item
        ))

        setDraft(current => current === content ? '' : current)
      }
    } catch {
      pendingSendRef.current = null
      setError('Message could not be sent. Your draft has been kept.')
    } finally {
      if (!waitingForAcknowledgement) {
        setSending(false)
      }
    }
  }

  const groupedMessages = []
  let previousDay = ''

  messages.forEach(message => {
    const day = formatDay(message.created_at)
    if (day !== previousDay) {
      groupedMessages.push({ type: 'day', id: `day-${message.id}`, label: day })
      previousDay = day
    }
    groupedMessages.push(message)
  })

  const homePath = user?.role === 'caregiver' ? '/caregiver' : '/patient'

  return (
    <main className="cc-page">
      <header className="cc-topbar">
        <button className="cc-back-button" onClick={() => navigate(homePath)} type="button">
          <ArrowLeft size={17} /> <span>Dashboard</span>
        </button>

        <div className="cc-brand">
          <span className="cc-brand-icon"><MessageCircle size={21} /></span>
          <div>
            <strong>Care Chat</strong>
            <small>Private care conversations</small>
          </div>
        </div>

        <div className="cc-top-actions">
          <span className="cc-secure-label">
            <ShieldCheck size={15} /> Secure workspace
          </span>
        </div>
      </header>

      <section className={`cc-workspace ${mobileChatOpen ? 'cc-mobile-chat-open' : ''}`}>
        <aside className="cc-sidebar">
          <div className="cc-sidebar-heading">
            <div>
              <span className="cc-eyebrow">YOUR CONNECTIONS</span>
              <h1>Messages</h1>
            </div>
            <span className="cc-count">{conversations.length}</span>
          </div>

          <p className="cc-sidebar-note">
            Chat privately with people connected to your care.
          </p>

          <div className="cc-conversation-list">
            {loadingConversations ? (
              <div className="cc-state">
                <LoaderCircle className="cc-spin" size={22} />
                <span>Loading conversations...</span>
              </div>
            ) : conversations.length === 0 ? (
              <div className="cc-empty-list">
                <span className="cc-empty-icon"><MessageCircle size={25} /></span>
                <strong>No conversations yet</strong>
                <p>Your assigned care connections will appear here.</p>
              </div>
            ) : conversations.map(conversation => (
              <button
                type="button"
                key={conversation.id}
                className={`cc-conversation ${selectedId === conversation.id ? 'active' : ''}`}
                onClick={() => setSelectedId(conversation.id)}
              >
                <span className="cc-avatar">{initials(conversation.participant_name)}</span>
                <span className="cc-conversation-copy">
                  <span className="cc-conversation-title">
                    <strong>{conversation.participant_name || 'Care connection'}</strong>
                    <small>{formatTime(conversation.last_message_at)}</small>
                  </span>
                  <span className="cc-conversation-preview">
                    {conversation.last_message || 'Start a conversation'}
                  </span>
                </span>
                {conversation.unread_count > 0 && (
                  <span className="cc-unread">{conversation.unread_count}</span>
                )}
              </button>
            ))}
          </div>

          <div className="cc-sidebar-footer">
            <ShieldCheck size={15} />
            Only assigned care connections can access these conversations.
          </div>
        </aside>

        <section className="cc-chat-panel">
          {!selectedConversation ? (
            <div className="cc-welcome">
              <span className="cc-welcome-icon"><MessageCircle size={28} /></span>
              <h2>Your care conversations</h2>
              <p>Select a connection to view messages, or wait for an assignment to become available.</p>
            </div>
          ) : (
            <>
              <header className="cc-chat-header">
                <button
                  className="cc-mobile-back"
                  type="button"
                  onClick={() => setMobileChatOpen(false)}
                  aria-label="Back to conversations"
                >
                  <ArrowLeft size={18} />
                </button>
                <span className="cc-avatar cc-avatar-large">
                  {initials(selectedConversation.participant_name)}
                </span>
                <div className="cc-chat-person">
                  <strong>{selectedConversation.participant_name || 'Care connection'}</strong>
                  <span>{selectedConversation.participant_role || 'Connected participant'}</span>
                </div>
                <span className={`cc-connection-status ${socketStatus}`}>
                  {socketStatus === 'connected'
                    ? <><Wifi size={14} /> Live</>
                    : socketStatus === 'connecting'
                      ? <><LoaderCircle className="cc-spin" size={14} /> Connecting</>
                      : <><WifiOff size={14} /> Offline</>}
                </span>
              </header>

              <div className="cc-message-area">
                <div className="cc-encryption-note">
                  <ShieldCheck size={14} />
                  This conversation is shared only with your assigned care connection.
                </div>

                {loadingMessages ? (
                  <div className="cc-state">
                    <LoaderCircle className="cc-spin" size={22} />
                    <span>Loading messages...</span>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="cc-first-message">
                    <span className="cc-first-icon"><MessageCircle size={25} /></span>
                    <strong>Start the conversation</strong>
                    <p>Send a message to {selectedConversation.participant_name}.</p>
                  </div>
                ) : (
                  <div className="cc-message-list">
                    {groupedMessages.map(item => {
                      if (item.type === 'day') {
                        return (
                          <div className="cc-day-divider" key={item.id}>
                            <span>{item.label}</span>
                          </div>
                        )
                      }

                      const ownMessage = item.sender_user_id === user?.id

                      return (
                        <div
                          className={`cc-message-row ${ownMessage ? 'own' : 'incoming'}`}
                          key={item.id}
                        >
                          <div className="cc-message-bubble">
                            <p>{item.content}</p>
                            <span className="cc-message-meta">
                              <time>{formatTime(item.created_at)}</time>
                              {ownMessage && (
                                item.read_at
                                  ? <span className="cc-read-state" title="Read"><CheckCheck size={14} /> Read</span>
                                  : <span className="cc-sent-state" title="Sent"><Check size={14} /></span>
                              )}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                    <div ref={bottomRef} />
                  </div>
                )}
              </div>

              {error && <div className="cc-inline-error">{error}</div>}

              <form className="cc-composer" onSubmit={handleSend}>
                <div className="cc-composer-field">
                  <textarea
                    value={draft}
                    onChange={event => setDraft(event.target.value)}
                    placeholder={`Message ${selectedConversation.participant_name || 'your connection'}...`}
                    rows={1}
                    maxLength={4000}
                    aria-label="Write a message"
                    onKeyDown={event => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault()
                        handleSend(event)
                      }
                    }}
                  />
                  <span className="cc-character-count">{draft.length}/4000</span>
                </div>
                <button
                  className="cc-send-button"
                  type="submit"
                  disabled={!draft.trim() || sending}
                  aria-label="Send message"
                >
                  {sending
                    ? <LoaderCircle className="cc-spin" size={18} />
                    : <Send size={18} />}
                </button>
              </form>
              <div className="cc-composer-hint">
                Press Enter to send · Shift + Enter for a new line
              </div>
            </>
          )}
        </section>
      </section>
    </main>
  )
}
