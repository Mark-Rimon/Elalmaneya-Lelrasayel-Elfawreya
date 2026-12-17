import { useState } from 'react'
import { api } from '../api'
import { useAuth } from '../state/AuthContext.jsx'
import Dialog from './Dialog.jsx'

/** Chat details, admins and deletion. The server enforces the same permissions. */
export default function ManageRoomDialog({ room, onClose }) {
  const { user } = useAuth()
  const [name, setName] = useState(room.name)
  const [bio, setBio] = useState(room.bio ?? '')
  const [note, setNote] = useState('')
  const isCreator = room.creator_id === user.user_id
  const canEdit = isCreator || room.members?.some((m) => m.user_id === user.user_id && m.admin_permission === 1)

  async function run(action, done) {
    setNote('')
    try {
      await action()
      setNote(done)
    } catch (e) {
      setNote(e.message)
    }
  }

  return (
    <Dialog title="Manage chat" onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); run(() => api.editChatroom(room.chatroom_id, { name, bio }), 'Chat saved.') }}>
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} required /></label>
        <label>Description<input value={bio} onChange={(e) => setBio(e.target.value)} disabled={!canEdit} /></label>
        {canEdit && <button className="btn btn-primary">Save chat</button>}
      </form>
      <ul>
        {(room.members ?? []).map((m) => (
          <li key={m.user_id}>
            {m.nickname || m.username}
            {m.user_id === room.creator_id ? ' (creator)' : m.admin_permission === 1 ? ' (admin)' : ''}
            {isCreator && m.user_id !== user.user_id && (
              <button type="button" className="btn" onClick={() => run(() => api.setAdmin(room.chatroom_id, m.username, m.admin_permission !== 1), 'Admins updated.')}>
                {m.admin_permission === 1 ? 'Remove admin' : 'Make admin'}
              </button>
            )}
          </li>
        ))}
      </ul>
      {note && <p role="status">{note}</p>}
      {isCreator && (
        <button type="button" className="btn btn-danger" onClick={() => window.confirm('Delete this chat and all its messages?') && run(() => api.deleteChatroom(room.chatroom_id), 'Chat deleted.')}>Delete chat</button>
      )}
    </Dialog>
  )
}
