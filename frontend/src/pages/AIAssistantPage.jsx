import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, BrainCircuit, Check, ChevronDown, Clock3,
  LoaderCircle, MessageCircle, Plus, Send, ShieldCheck,
  Sparkles, RefreshCw, Bot, X
} from 'lucide-react'

import api from '../services/api'
import './AIAssistantPage.css'

const suggestions = [
  {
    icon: Clock3,
    title: 'My medication schedule',
    description: 'Understand my medication timings',
    prompt: 'Explain my current medication schedule, including timings and saved instructions.'
  },
  {
    icon: MessageCircle,
    title: 'Medication instructions',
    description: 'Understand my saved instructions',
    prompt: 'Explain the instructions saved for my medications in simple language.'
  },
  {
    icon: Check,
    title: 'Recent dose history',
    description: 'Review my recent dose records',
    prompt: 'Summarize my recent recorded dose history.'
  }
]

function renderInline(text, keyPrefix) {
  const parts = text.split(/(\*\*.*?\*\*|`.*?`)/g)

  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={`${keyPrefix}-${index}`}>{part.slice(2, -2)}</strong>
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={`${keyPrefix}-${index}`}>{part.slice(1, -1)}</code>
    }

    return part
  })
}

function renderList(list, key) {
  const List = list.type === 'number' ? 'ol' : 'ul'

  return (
    <List key={key}>
      {list.items.map((item, index) => (
        <li key={`${key}-${index}`}>
          {renderInline(item.text, `${key}-${index}`)}
          {item.children
            ? renderList(item.children, `${key}-${index}-nested`)
            : null}
        </li>
      ))}
    </List>
  )
}

function FormattedMessage({ content }) {
  const lines = content.split('\n')
  const elements = []

  let currentList = null
  let listStack = []

  function flushList() {
    if (!currentList) return

    elements.push(
      renderList(currentList, `list-${elements.length}`)
    )

    currentList = null
    listStack = []
  }

  function createList(type, indent) {
    return {
      type,
      indent,
      items: [],
      lastItem: null
    }
  }

  function addListItem(level, text) {
    const item = {
      text,
      children: null
    }

    level.items.push(item)
    level.lastItem = item
  }

  lines.forEach((line, index) => {
    const trimmed = line.trim()

    const listMatch = line.match(
      /^(\s*)([-*?]|\d+[.)])\s+(.+)$/
    )

    if (listMatch) {
      const indent = listMatch[1].replace(/\t/g, '  ').length
      const type = /^\d/.test(listMatch[2]) ? 'number' : 'bullet'
      const text = listMatch[3]

      if (!currentList) {
        currentList = createList(type, indent)
        listStack = [currentList]
        addListItem(currentList, text)
        return
      }

      while (
        listStack.length > 1 &&
        indent < listStack[listStack.length - 1].indent
      ) {
        listStack.pop()
      }

      let level = listStack[listStack.length - 1]

      if (indent > level.indent && level.lastItem) {
        if (
          level.lastItem.children &&
          level.lastItem.children.type !== type
        ) {
          flushList()
          currentList = createList(type, indent)
          listStack = [currentList]
          addListItem(currentList, text)
          return
        }

        if (!level.lastItem.children) {
          level.lastItem.children = createList(type, indent)
        }

        level = level.lastItem.children
        listStack.push(level)
      } else if (level.type !== type) {
        flushList()
        currentList = createList(type, indent)
        listStack = [currentList]
        addListItem(currentList, text)
        return
      }

      addListItem(level, text)
      return
    }

    flushList()

    if (!trimmed) return

    if (/^\\?---+\s*$/.test(trimmed)) {
      elements.push(
        <hr key={`divider-${index}`} className="ai-message-divider" />
      )
      return
    }

    if (/^#{1,3}\s/.test(trimmed)) {
      const level = trimmed.match(/^#+/)[0].length
      const Heading = level === 1 ? 'h3' : 'h4'

      elements.push(
        <Heading key={`heading-${index}`}>
          {renderInline(
            trimmed.replace(/^#{1,3}\s+/, ''),
            `heading-${index}`
          )}
        </Heading>
      )
      return
    }

    elements.push(
      <p key={`paragraph-${index}`}>
        {renderInline(trimmed, `paragraph-${index}`)}
      </p>
    )
  })

  flushList()

  return <div className="ai-formatted-message">{elements}</div>
}

export default function AIAssistantPage() {
  const navigate = useNavigate()
  const bottomRef = useRef(null)
  const textareaRef = useRef(null)

  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [mobileInfoOpen, setMobileInfoOpen] = useState(false)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  async function sendMessage(rawMessage, previousMessages = messages) {
    const content = rawMessage.trim()

    if (!content || sending) return

    const history = previousMessages
      .filter(item => item.role === 'user' || item.role === 'assistant')
      .slice(-12)
      .map(item => ({
        role: item.role,
        content: item.content
      }))

    setMessages(current => [
      ...current,
      { role: 'user', content }
    ])

    setInput('')
    setError('')
    setSending(true)

    try {
      const response = await api.post('/api/ai-assistant/chat', {
        message: content,
        history
      })

      const reply = response.data?.reply

      if (!reply || typeof reply !== 'string') {
        throw new Error('The assistant returned an empty response.')
      }

      setMessages(current => [
        ...current,
        { role: 'assistant', content: reply }
      ])
    } catch (requestError) {
      const detail = requestError.response?.data?.detail

      setError(
        typeof detail === 'string'
          ? detail
          : 'Something went wrong. Please try again.'
      )
    } finally {
      setSending(false)
    }
  }

  function submitMessage(event) {
    event.preventDefault()
    sendMessage(input)
  }

  function retryLastMessage() {
    if (sending) return

    const index = messages.map(item => item.role).lastIndexOf('user')
    if (index < 0) return

    sendMessage(messages[index].content, messages.slice(0, index))
  }

  function startNewChat() {
    if (sending) return

    setMessages([])
    setInput('')
    setError('')
  }

  function chooseSuggestion(prompt) {
    sendMessage(prompt, messages)
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submitMessage(event)
    }
  }

  return (
    <main className="ai-workspace">

      <aside className="ai-sidebar">
        <div className="ai-brand">
          <div className="ai-brand-mark">
            <BrainCircuit size={23} />
          </div>
          <div>
            <strong>PillSync</strong>
            <span>INTELLIGENT CARE</span>
          </div>
        </div>

        <button
          className="ai-sidebar-new"
          type="button"
          onClick={startNewChat}
          disabled={sending || messages.length === 0}
        >
          <Plus size={17} />
          New conversation
        </button>

        <div className="ai-sidebar-label">YOUR WORKSPACE</div>

        <button className="ai-sidebar-item active" type="button">
          <MessageCircle size={17} />
          <span>AI Assistant</span>
          <span className="ai-active-indicator" />
        </button>

        <div className="ai-sidebar-spacer" />

        <div className="ai-sidebar-safety">
          <ShieldCheck size={19} />
          <div>
            <strong>Your health matters</strong>
            <span>Your medication information is handled through your authenticated account.</span>
          </div>
        </div>

        <button
          className="ai-sidebar-back"
          type="button"
          onClick={() => navigate('/patient')}
        >
          <ArrowLeft size={17} />
          Back to dashboard
        </button>
      </aside>

      <section className="ai-main">

        <header className="ai-header">
          <div className="ai-header-left">
            <div className="ai-header-avatar">
              <Bot size={20} />
              <span />
            </div>

            <div>
              <strong>PillSync AI</strong>
              <span><i /> Your personal medication assistant</span>
            </div>
          </div>

          <div className="ai-header-actions">
            <span className="ai-model-chip">
              <Sparkles size={13} />
              AI Assistant
            </span>

            <button
              className="ai-mobile-info"
              type="button"
              onClick={() => setMobileInfoOpen(value => !value)}
              aria-label="Toggle safety information"
            >
              <ShieldCheck size={18} />
            </button>

            <button
              className="ai-icon-button"
              type="button"
              onClick={startNewChat}
              disabled={sending || messages.length === 0}
              title="Start a new chat"
            >
              <RefreshCw size={17} />
            </button>
          </div>
        </header>

        {mobileInfoOpen && (
          <div className="ai-mobile-safety">
            AI responses are informational and do not replace medical advice.
            Consult your doctor or pharmacist for treatment decisions.
            <button onClick={() => setMobileInfoOpen(false)} type="button">
              <X size={15} />
            </button>
          </div>
        )}

        <div className={`ai-conversation ${messages.length === 0 ? 'is-empty' : ''}`}>

          {messages.length === 0 ? (
            <div className="ai-welcome">

              <div className="ai-orb">
                <div className="ai-orb-inner">
                  <BrainCircuit size={34} />
                </div>
                <span className="ai-orb-ring ring-one" />
                <span className="ai-orb-ring ring-two" />
              </div>

              <div className="ai-welcome-eyebrow">
                <Sparkles size={13} />
                YOUR PERSONAL HEALTH COMPANION
              </div>

              <h1>
                A little more clarity.
                <br />
                <span>A little more confidence.</span>
              </h1>

              <p className="ai-welcome-description">
                Ask about your saved medications, schedules and dose history.
                Let's make your medication routine easier to understand.
              </p>

              <div className="ai-prompt-heading">
                <span>GET STARTED</span>
                <span>Choose a suggestion</span>
              </div>

              <div className="ai-prompt-grid">
                {suggestions.map((item, index) => {
                  const Icon = item.icon

                  return (
                    <button
                      className="ai-prompt-card"
                      key={item.title}
                      type="button"
                      disabled={sending}
                      onClick={() => chooseSuggestion(item.prompt)}
                      style={{ '--prompt-index': index }}
                    >
                      <span className="ai-prompt-icon">
                        <Icon size={19} />
                      </span>

                      <strong>{item.title}</strong>
                      <small>{item.description}</small>

                      <span className="ai-prompt-arrow">↗</span>
                    </button>
                  )
                })}
              </div>

            </div>
          ) : (
            <div className="ai-message-list">
              <div className="ai-date-divider">
                <span>CONVERSATION</span>
              </div>

              {messages.map((message, index) => (
                <article
                  className={`ai-message ${message.role === 'user' ? 'user-message' : 'assistant-message'}`}
                  key={`${message.role}-${index}`}
                >
                  {message.role === 'assistant' && (
                    <div className="ai-message-avatar">
                      <Sparkles size={17} />
                    </div>
                  )}

                  <div className="ai-message-content">
                    <div className="ai-message-meta">
                      <strong>
                        {message.role === 'user' ? 'You' : 'PillSync AI'}
                      </strong>
                    </div>

                    <div className="ai-message-bubble">
                      {message.role === 'assistant'
                        ? <FormattedMessage content={message.content} />
                        : <p>{message.content}</p>}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {sending && (
            <div className="ai-typing-row">
              <div className="ai-message-avatar">
                <Sparkles size={17} />
              </div>

              <div className="ai-typing-content">
                <strong>PillSync AI</strong>
                <div className="ai-typing-bubble">
                  <span />
                  <span />
                  <span />
                  <small>Thinking through your question...</small>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="ai-error">
              <div>
                <strong>Unable to get a response</strong>
                <span>{error}</span>
              </div>
              <button type="button" onClick={retryLastMessage} disabled={sending}>
                <RefreshCw size={14} />
                Retry
              </button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        <div className="ai-composer-area">
          <form className="ai-composer" onSubmit={submitMessage}>
            <div className="ai-composer-top">
              <Sparkles size={16} />
              <textarea
                ref={textareaRef}
                value={input}
                onChange={event => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything about your medication routine..."
                rows={1}
                maxLength={2000}
                disabled={sending}
              />
              <button
                type="submit"
                className="ai-send"
                disabled={!input.trim() || sending}
                aria-label="Send message"
              >
                {sending
                  ? <LoaderCircle size={19} className="ai-spin" />
                  : <Send size={19} />}
              </button>
            </div>

            <div className="ai-composer-bottom">
              <span><ShieldCheck size={13} /> Private and patient-specific</span>
              <span>Enter to send · Shift + Enter for new line</span>
            </div>
          </form>

          <p className="ai-disclaimer">
            PillSync AI can make mistakes. It does not diagnose or prescribe.
            Always confirm medical decisions with your healthcare professional.
          </p>
        </div>

      </section>
    </main>
  )
}
