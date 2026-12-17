import { useState } from 'react'
import { api } from '../api'
import Dialog from './Dialog.jsx'

/** Edit and delete controls under one of your own messages. */
export default function MessageActions({ message }) {
  const [draft, setDraft] = useState(null) // not null while editing
  const [error, setError] = useState('')

  async function run(action) {
    setError('')
    try {
      await action()
      setDraft(null)
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <div className="msg-actions">
      <button type="button" onClick={() => setDraft(message.content)}>Edit</button>
      <button type="button" onClick={() => window.confirm('Delete this message for everyone?') && run(() => api.deleteMessage(message.message_id))}>Delete</button>
      {error && <span role="alert">{error}</span>}
      {draft !== null && (
        <Dialog title="Edit message" onClose={() => setDraft(null)}>
          <form className="form" onSubmit={(e) => { e.preventDefault(); run(() => api.editMessage(message.message_id, draft)) }}>
            <label>Message<textarea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="btn btn-primary" disabled={!draft.trim()}>Save message</button>
          </form>
        </Dialog>
      )}
    </div>
  )
}
