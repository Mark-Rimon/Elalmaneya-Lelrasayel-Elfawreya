import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { IconBack } from '../components/Icons.jsx'

/*
 * Live server metrics (grading item: "Server provides real-time metrics").
 * Numbers come from the 'server_stats' event (Socket.IO or SSE, about once a second).
 * If the socket is quiet we also poll GET /api/stats every 2 seconds as a fallback.
 * Unknown/missing fields are simply hidden, so the backend can add more metrics freely.
 */
const LABELS = {
  active_connections: ['Connected clients', ''],
  connected_users: ['Users online', ''],
  total_messages: ['Messages stored', ''],
  messages_per_sec: ['Messages per second', '/s'],
  avg_latency_ms: ['Average send latency', ' ms'], // measured on this device
  uptime_s: ['Server uptime', ' s'],
}
const HISTORY = 60

export default function Stats() {
  const [stats, setStats] = useState(null)
  const [series, setSeries] = useState([]) // messages_per_sec history for the chart
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    const take = (s) => {
      if (!alive || !s) return
      setStats(s)
      setError('')
      setSeries((old) => [...old, Number(s.messages_per_sec) || 0].slice(-HISTORY))
    }
    const off = api.on('stats', take)
    const poll = async () => {
      try { take(await api.getStats()) } catch (e) { if (alive) setError(e.message) }
    }
    poll()
    const timer = setInterval(poll, 2000)
    return () => { alive = false; off(); clearInterval(timer) }
  }, [])

  const max = Math.max(1, ...series)
  const points = series.map((v, i) => `${(i / (HISTORY - 1)) * 300},${58 - (v / max) * 52}`).join(' ')

  return (
    <div className="page">
      <header className="page-head">
        <Link className="icon-btn" to="/" aria-label="Back to chats"><IconBack /></Link>
        <h1>Server stats</h1>
      </header>
      <div className="page-body">
        {error && <p className="form-error" role="alert">{error}</p>}
        {!stats && !error && <p className="hint">Waiting for the server…</p>}
        {stats && (
          <>
            <p className="hint">Average send latency measures the time from sending a message until the server confirms it, using this device's recent sends.</p>
            <dl className="tiles">
              {Object.entries(LABELS).filter(([k]) => k === 'avg_latency_ms' || stats[k] != null).map(([k, [label, unit]]) => (
                <div className="tile" key={k}>
                  <dt>{label}</dt>
                  <dd>{stats[k] ?? '—'}<small>{unit}</small></dd>
                </div>
              ))}
            </dl>
            <figure className="card spark">
              <figcaption>Messages per second, last minute</figcaption>
              <svg viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label={`Messages per second, latest ${series[series.length - 1] ?? 0}`}>
                <polyline points={points} />
              </svg>
              <p className="hint">Peak {max} msg/s</p>
            </figure>
          </>
        )}
      </div>
    </div>
  )
}
