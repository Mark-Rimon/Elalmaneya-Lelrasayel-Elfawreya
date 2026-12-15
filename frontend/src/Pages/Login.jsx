import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext.jsx'

/* Login and sign-up on one page. Switching tabs keeps what you typed in username/password. */
export default function Login() {
  const { user, login, register } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [form, setForm] = useState({ username: '', password: '', nickname: '', bio: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const isRegister = mode === 'register'

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (form.username.trim().length < 3) return setError('Username needs at least 3 characters.')
    if (/\s/.test(form.username.trim())) return setError('Username cannot contain spaces.')
    if (!form.password) return setError('Enter your password.')
    setBusy(true)
    try {
      if (isRegister) await register({ username: form.username, password: form.password, nickname: form.nickname, bio: form.bio })
      else await login(form.username, form.password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <section className="auth-hero" aria-hidden="true">
        <svg className="postmark" viewBox="0 0 200 200">
          <defs><path id="ring" d="M100,100 m-72,0 a72,72 0 1,1 144,0 a72,72 0 1,1 -144,0" /></defs>
          <circle cx="100" cy="100" r="92" />
          <circle cx="100" cy="100" r="58" />
          <text><textPath href="#ring" textLength="440" lengthAdjust="spacing"> أرقي جودة خدمة توصيل الرسائل الفورية. ! إحذروا التقليد ! واو</textPath></text>
          <path d="M72 100l20 20 38-42" />
        </svg>
        <p className="auth-tag">الشركة الامانية تقدم لكم</p>
      </section>

      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>{isRegister ? 'Create your account' : 'Welcome back'}</h1>

        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!isRegister} onClick={() => { setMode('login'); setError('') }}>Log in</button>
          <button type="button" role="tab" aria-selected={isRegister} onClick={() => { setMode('register'); setError('') }}>Sign up</button>
        </div>

        <label>Username
          <input value={form.username} onChange={set('username')} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus />
        </label>
        <label>Password
          <input type="password" value={form.password} onChange={set('password')} autoComplete={isRegister ? 'new-password' : 'current-password'} />
        </label>
        {isRegister && (
          <>
            <label>Nickname (optional)
              <input value={form.nickname} onChange={set('nickname')} maxLength={40} />
            </label>
            <label>Bio (optional)
              <input value={form.bio} onChange={set('bio')} maxLength={140} />
            </label>
          </>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Log in'}
        </button>
      </form>
    </div>
  )
}
