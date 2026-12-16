import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useChat } from '../state/ChatContext.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import Avatar, { displayName } from './Avatar.jsx'
import ConnectionBadge from './ConnectionBadge.jsx'
import Dialog from './Dialog.jsx'
import MemberPicker from './MemberPicker.jsx'
import { IconPlus, IconPulse, IconSettings, IconNetwork } from './Icons.jsx'
import { listTime } from '../lib/format.js'

/** Left column: app name, shortcuts, and the list of chats (newest activity first). */
export default function ChatList() {
  const { rooms, roomsLoaded, unread } = useChat()
  const { user } = useAuth()
  const [creating, setCreating] = useState(false)

  const sorted = [...rooms].sort((a, b) => {
    const ta = a.last_message ? Date.parse(a.last_message.sent_at) : 0
    const tb = b.last_message ? Date.parse(b.last_message.sent_at) : 0
    return tb - ta || b.chatroom_id - a.chatroom_id
  })

  return (
    <aside className="chatlist" aria-label="Chats">
      <header className="chatlist-head">
        <div className="brand">
          <h1>Elalmaneya</h1>
          <ConnectionBadge />
        </div>
        <nav className="head-actions" aria-label="Shortcuts">
          <button type="button" className="icon-btn" onClick={() => setCreating(true)} aria-label="New chat"><IconPlus /></button>
          <Link className="icon-btn" to="/stats" aria-label="Server stats"><IconPulse /></Link>
          <Link className="icon-btn" to="/network-stats" aria-label="Network stats"><IconNetwork /></Link>
          <Link className="icon-btn" to="/settings" aria-label="Settings"><IconSettings /></Link>
        </nav>
      </header>

      <ul className="rooms">
        {!roomsLoaded && <li className="rooms-note">Loading chats…</li>}
        {roomsLoaded && sorted.length === 0 && (
          <li className="rooms-note">No chats yet. Tap + to start one.</li>
        )}
        {sorted.map((r) => {
          const last = r.last_message
          const mine = last && last.sender_id === user.user_id
          const count = unread[r.chatroom_id] ?? 0
          return (
            <li key={r.chatroom_id}>
              <NavLink to={`/c/${r.chatroom_id}`} className="room">
                <Avatar name={r.name} size={46} />
                <span className="room-body">
                  <span className="room-top">
                    <strong>{r.name}</strong>
                    {last && <time dateTime={last.sent_at}>{listTime(last.sent_at)}</time>}
                  </span>
                  <span className="room-bottom">
                    <span className="room-preview">
                      {last ? `${mine ? 'You' : last.sender_nickname || last.sender_username || 'Someone'}: ${last.content}` : 'No messages yet'}
                    </span>
                    {count > 0 && <span className="badge" aria-label={`${count} unread`}>{count > 99 ? '99+' : count}</span>}
                  </span>
                </span>
              </NavLink>
            </li>
          )
        })}
      </ul>

      <footer className="chatlist-foot">
        <Avatar name={displayName(user)} size={32} />
        <span>{displayName(user)}</span>
      </footer>

      {creating && <NewChatDialog onClose={() => setCreating(false)} />}
    </aside>
  )
}

function NewChatDialog({ onClose }) {
  const { createRoom } = useChat()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')
  const [members, setMembers] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { room, failed } = await createRoom({ name, bio, usernames: members })
      if (failed.length) alert(`Chat created, but some people could not be added:\n${failed.join('\n')}`)
      onClose()
      navigate(`/c/${room.chatroom_id}`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Dialog title="New chat" onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label>Chat name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Networks project" autoFocus />
        </label>
        <label>Description (optional)
          <input value={bio} onChange={(e) => setBio(e.target.value)} maxLength={140} />
        </label>
        <div className="field">
          <span className="field-label">Add people</span>
          <MemberPicker selected={members} onChange={setMembers} />
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create chat'}</button>
      </form>
    </Dialog>
  )
}
