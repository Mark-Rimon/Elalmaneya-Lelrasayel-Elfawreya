import { useEffect, useState } from 'react'
import { api } from '../api'
import Avatar, { displayName } from './Avatar.jsx'

/*
 * Search for users and collect them as chips.
 * `exclude` = usernames that are already in the chat (hidden from results).
 */
export default function MemberPicker({ selected, onChange, exclude = [] }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    const q = query.trim()
    if (!q) { setResults([]); return }
    let alive = true
    const timer = setTimeout(() => {
      api.searchUsers(q)
        .then((rows) => { if (alive) { setResults(rows); setError('') } })
        .catch((e) => alive && setError(e.message))
    }, 250) // wait for the person to stop typing
    return () => { alive = false; clearTimeout(timer) }
  }, [query])

  const hidden = new Set([...exclude, ...selected])
  const visible = results.filter((u) => !hidden.has(u.username))

  return (
    <div className="picker">
      {selected.length > 0 && (
        <ul className="chips" aria-label="Selected people">
          {selected.map((u) => (
            <li key={u}>
              <button type="button" className="chip" onClick={() => onChange(selected.filter((x) => x !== u))} aria-label={`Remove ${u}`}>
                {u} <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by username or nickname" aria-label="Search people" />
      {error && <p className="form-error" role="alert">{error}</p>}
      {query.trim() && !error && visible.length === 0 && <p className="hint">No one found. Usernames must match exactly.</p>}
      <ul className="picker-results">
        {visible.map((u) => (
          <li key={u.user_id}>
            <button type="button" onClick={() => { onChange([...selected, u.username]); setQuery('') }}>
              <Avatar name={displayName(u)} size={32} />
              <span><strong>{displayName(u)}</strong> <small>@{u.username}</small></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
