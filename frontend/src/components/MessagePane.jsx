import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useChat } from '../state/ChatContext.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import Avatar from './Avatar.jsx'
import Composer from './Composer.jsx'
import Dialog from './Dialog.jsx'
import ManageRoomDialog from './ManageRoomDialog.jsx'
import MessageActions from './MessageActions.jsx'
import MemberPicker from './MemberPicker.jsx'
import { IconBack, IconDown, IconUserPlus } from './Icons.jsx'
import { dayLabel, formatTime, sameDay } from '../lib/format.js'

/** Right column: one conversation. */
export default function MessagePane({ roomId }) {
  const { rooms, roomsLoaded, messages, pending, connected, send, retry, discard, openRoom } = useChat()
  const { user } = useAuth()
  const [adding, setAdding] = useState(false)
  const [managing, setManaging] = useState(false)
  const listRef = useRef(null)
  const stickRef = useRef(true) // true while the reader is at the bottom
  const [showJump, setShowJump] = useState(false)

  const room = rooms.find((r) => r.chatroom_id === roomId)
  const sent = messages[roomId] ?? []
  const waiting = pending.filter((p) => p.chatroom_id === roomId)

  useEffect(() => {
    stickRef.current = true // a freshly opened chat starts at the newest message
    openRoom(roomId)
    return () => openRoom(null)
  }, [roomId, openRoom])

  // Follow new messages only if the reader is already at the bottom (or just sent one).
  useLayoutEffect(() => {
    const el = listRef.current
    if (!el) return
    const lastIsMine = waiting.length > 0 || sent[sent.length - 1]?.sender_id === user.user_id
    if (stickRef.current || lastIsMine) {
      el.scrollTop = el.scrollHeight
      setShowJump(false)
    } else {
      setShowJump(true)
    }
  }, [roomId, sent.length, waiting.length, user.user_id]) // eslint-disable-line react-hooks/exhaustive-deps

  function onScroll() {
    const el = listRef.current
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    if (stickRef.current) setShowJump(false)
  }

  if (!room) {
    return (
      <div className="pane-empty">
        <p>{roomsLoaded ? 'This chat does not exist, or you are not a member.' : 'Loading…'}</p>
        <Link className="btn" to="/">Back to chats</Link>
      </div>
    )
  }

  const memberCount = room.members?.length
  const group = !memberCount || memberCount > 2
  const rows = []
  let prev = null
  for (const m of sent) {
    if (!prev || !sameDay(prev.sent_at, m.sent_at)) rows.push({ kind: 'day', key: `d${m.message_id}`, label: dayLabel(m.sent_at) })
    rows.push({ kind: 'msg', key: `m${m.message_id}`, m })
    prev = m
  }

  return (
    <div className="pane">
      <header className="pane-head">
        <Link className="icon-btn back" to="/" aria-label="Back to chats"><IconBack /></Link>
        <Avatar name={room.name} size={40} />
        <div className="pane-title">
          <h2>{room.name}</h2>
          <p>{memberCount ? room.members.map((u) => u.nickname || u.username).join(', ') : room.bio}</p>
        </div>
        <button type="button" className="icon-btn" onClick={() => setAdding(true)} aria-label="Add people"><IconUserPlus /></button>
        <button type="button" className="btn" onClick={() => setManaging(true)}>Manage</button>
      </header>

      <div className="log" ref={listRef} onScroll={onScroll} role="log" aria-live="polite" aria-label="Messages">
        {rows.length === 0 && waiting.length === 0 && <p className="log-empty">No messages yet. Say hello.</p>}
        {rows.map((r) => {
          if (r.kind === 'day') return <div key={r.key} className="day"><span>{r.label}</span></div>
          const m = r.m
          const mine = m.sender_id === user.user_id
          return (
            <div key={r.key} className={`msg ${mine ? 'msg-mine' : 'msg-theirs'}`}>
              <span className="msg-author">{mine ? 'You' : (m.sender_nickname || m.sender_username || 'Someone')}</span>
              <p>{m.content}</p>
              <time dateTime={m.sent_at}>{formatTime(m.sent_at)}</time>
              {mine && <MessageActions message={m} />}
            </div>
          )
        })}
        {waiting.map((p) => (
          <div key={p.client_id} className={`msg msg-mine msg-pending msg-${p.status}`}>
            <p>{p.content}</p>
            <span className="msg-state">
              {p.status === 'sending' && 'Sending…'}
              {p.status === 'failed' && (
                <>{connected ? 'Not sent. ' : 'Waiting for connection. '}<button type="button" onClick={() => retry(p.client_id)}>Retry</button></>
              )}
              {p.status === 'rejected' && (
                <>{p.error || 'Rejected.'} <button type="button" onClick={() => discard(p.client_id)}>Remove</button></>
              )}
            </span>
          </div>
        ))}
      </div>

      {showJump && (
        <button type="button" className="jump" onClick={() => { listRef.current.scrollTop = listRef.current.scrollHeight }}>
          <IconDown /> New messages
        </button>
      )}

      <Composer onSend={(text) => send(roomId, text)} />

      {managing && <ManageRoomDialog room={room} onClose={() => setManaging(false)} />}
      {adding && <AddPeopleDialog room={room} onClose={() => setAdding(false)} />}
    </div>
  )
}

function AddPeopleDialog({ room, onClose }) {
  const { addMembers } = useChat()
  const [selected, setSelected] = useState([])
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState([])

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    const failed = await addMembers(room.chatroom_id, selected)
    setBusy(false)
    if (failed.length) setErrors(failed)
    else onClose()
  }

  return (
    <Dialog title={`Add people to ${room.name}`} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <MemberPicker selected={selected} onChange={setSelected} exclude={(room.members ?? []).map((u) => u.username)} />
        {errors.map((er) => <p key={er} className="form-error" role="alert">{er}</p>)}
        <button className="btn btn-primary" disabled={busy || selected.length === 0}>{busy ? 'Adding…' : 'Add'}</button>
      </form>
    </Dialog>
  )
}
