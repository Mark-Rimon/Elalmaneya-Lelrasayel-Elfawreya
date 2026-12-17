import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { getProtocol, setProtocol } from '../api/real.js'
import { useAuth } from '../state/AuthContext.jsx'
import { IconBack } from '../components/Icons.jsx'

/* Profile, password and logout. The backend asks for the current password before changing a profile. */
export default function Settings() {
  const { user, setUser, logout } = useAuth()
  const navigate = useNavigate()

  const [profile, setProfile] = useState({ username: user.username, nickname: user.nickname ?? '', bio: user.bio ?? '', password: '' })
  const [profileMsg, setProfileMsg] = useState(null) // {ok, text}
  const [pw, setPw] = useState({ old: '', next: '' })
  const [pwMsg, setPwMsg] = useState(null)

  async function saveProfile(e) {
    e.preventDefault()
    setProfileMsg(null)
    if (!profile.password) return setProfileMsg({ ok: false, text: 'Enter your current password to save changes.' })
    try {
      setUser(await api.updateProfile(profile))
      setProfile({ ...profile, password: '' })
      setProfileMsg({ ok: true, text: 'Profile saved.' })
    } catch (err) {
      setProfileMsg({ ok: false, text: err.message })
    }
  }

  async function savePassword(e) {
    e.preventDefault()
    setPwMsg(null)
    if (!pw.old || !pw.next) return setPwMsg({ ok: false, text: 'Fill in both passwords.' })
    try {
      await api.changePassword(pw.old, pw.next)
      setPw({ old: '', next: '' })
      setPwMsg({ ok: true, text: 'Password changed.' })
    } catch (err) {
      setPwMsg({ ok: false, text: err.message })
    }
  }

  const [deletePw, setDeletePw] = useState('')
  const [deleteMsg, setDeleteMsg] = useState(null)
  async function removeAccount(e) {
    e.preventDefault()
    if (!window.confirm('Delete your account permanently?')) return
    try {
      await api.deleteAccount(deletePw)
      setUser(null)
      navigate('/login', { replace: true })
    } catch (err) {
      setDeleteMsg({ ok: false, text: err.message })
    }
  }

  async function out(all) {
    await logout(all)
    navigate('/login', { replace: true })
  }

  // reload so the app reconnects using the chosen protocol
  function changeProtocol(e) {
    setProtocol(e.target.value)
    window.location.reload()
  }

  const note = (m) => m && <p className={m.ok ? 'form-ok' : 'form-error'} role={m.ok ? 'status' : 'alert'}>{m.text}</p>

  return (
    <div className="page">
      <header className="page-head">
        <Link className="icon-btn" to="/" aria-label="Back to chats"><IconBack /></Link>
        <h1>Settings</h1>
      </header>

      <div className="page-body">
        <form className="card form" onSubmit={saveProfile}>
          <h2>Profile</h2>
          <label>Username
            <input value={profile.username} onChange={(e) => setProfile({ ...profile, username: e.target.value })} autoCapitalize="none" spellCheck={false} />
          </label>
          <label>Nickname
            <input value={profile.nickname} onChange={(e) => setProfile({ ...profile, nickname: e.target.value })} maxLength={40} />
          </label>
          <label>Bio
            <input value={profile.bio} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} maxLength={140} />
          </label>
          <label>Current password
            <input type="password" value={profile.password} onChange={(e) => setProfile({ ...profile, password: e.target.value })} autoComplete="current-password" />
          </label>
          {note(profileMsg)}
          <button className="btn btn-primary">Save profile</button>
        </form>

        <form className="card form" onSubmit={savePassword}>
          <h2>Password</h2>
          <label>Old password
            <input type="password" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} autoComplete="current-password" />
          </label>
          <label>New password
            <input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" />
          </label>
          {note(pwMsg)}
          <button className="btn btn-primary">Change password</button>
        </form>

        {api.mode === 'real' && (
          <section className="card form">
            <h2>Connection</h2>
            <label>Messaging protocol
              <select defaultValue={getProtocol()} onChange={changeProtocol}>
                <option value="socketio">Socket.IO (WebSocket)</option>
                <option value="http">HTTP + Server-Sent Events</option>
              </select>
            </label>
          </section>
        )}

        <form className="card form" onSubmit={removeAccount}>
          <h2>Delete account</h2>
          <label>Current password
            <input type="password" value={deletePw} onChange={(e) => setDeletePw(e.target.value)} autoComplete="current-password" required />
          </label>
          {note(deleteMsg)}
          <button className="btn btn-danger">Delete account</button>
        </form>

        <section className="card form">
          <h2>Session</h2>
          <button type="button" className="btn" onClick={() => out(false)}>Log out</button>
          <button type="button" className="btn btn-danger" onClick={() => out(true)}>Log out on all devices</button>
        </section>
      </div>
    </div>
  )
}
