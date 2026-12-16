import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { IconBack } from '../components/Icons.jsx'

const PROTOCOLS = {
  socketio: 'Socket.IO',
  'http+sse': 'HTTP + SSE',
}

function formatMs(value) {
  return value == null ? '—' : `${Number(value).toFixed(2)} ms`
}

export default function NetworkStats() {
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(null)
  const [results, setResults] = useState([])
  const [error, setError] = useState('')
  const [finishedAt, setFinishedAt] = useState('')

  async function startBenchmark() {
    setRunning(true)
    setProgress({ stage: 'starting', completed: 0, total: 100, protocol: 'socketio', extraClients: 0, caseIndex: 0, casesTotal: 6 })
    setResults([])
    setError('')
    setFinishedAt('')
    try {
      const outcome = await api.runNetworkBenchmark(setProgress)
      setResults(outcome.results)
      setFinishedAt(new Date().toLocaleString())
      setProgress({ stage: 'complete', completed: 100, total: 100, caseIndex: 6, casesTotal: 6 })
    } catch (e) {
      setError(e.message || 'The benchmark could not be completed.')
      setProgress((current) => current ? { ...current, stage: 'failed' } : null)
    } finally {
      setRunning(false)
    }
  }

  const caseLabel = progress?.stage === 'complete'
    ? 'All test cases completed'
    : progress?.stage === 'connecting'
      ? `Connecting background load clients (${progress.completed}/${progress.total})`
      : progress?.stage === 'running'
        ? `Testing ${PROTOCOLS[progress.protocol]} with ${progress.extraClients} extra clients`
        : progress?.stage === 'starting'
          ? `Preparing ${PROTOCOLS[progress.protocol]} test with ${progress.extraClients} extra clients`
          : progress?.stage === 'failed' ? 'Benchmark stopped' : 'Ready to run'

  return (
    <div className="page">
      <header className="page-head">
        <Link className="icon-btn" to="/" aria-label="Back to chats"><IconBack /></Link>
        <h1>Network stats</h1>
      </header>
      <div className="page-body network-page-body">
        <section className="card network-intro">
          <div>
            <h2>Network performance benchmark</h2>
            <p>Compare message delivery latency using Socket.IO and HTTP + Server-Sent Events under increasing connection load.</p>
          </div>
          <button className="btn btn-primary" type="button" onClick={startBenchmark} disabled={running || api.mode !== 'real'}>
            {running ? 'Benchmark running…' : results.length ? 'Run benchmark again' : 'Start benchmark'}
          </button>
          {api.mode !== 'real' && <p className="form-error">Switch off mock mode to run a real network benchmark.</p>}
          <p className="hint">Each test case sends 100 messages. The benchmark creates or reuses a dedicated “Network Benchmark” chatroom so test messages do not clutter your regular conversations.</p>
        </section>

        <section className="card benchmark-progress" aria-live="polite">
          <div className="benchmark-progress-head">
            <h2>Test progress</h2>
            <strong>{progress?.stage === 'complete' ? '6 / 6' : progress ? `${Math.min((progress.caseIndex ?? 0) + 1, 6)} / 6` : 'Not started'}</strong>
          </div>
          <p>{caseLabel}</p>
          <div className="progress-track" role="progressbar" aria-label="Benchmark progress" aria-valuemin="0" aria-valuemax="600" aria-valuenow={progress?.stage === 'complete' ? 600 : Math.min((progress?.caseIndex || 0) * 100 + (progress?.stage === 'running' ? progress.completed : 0), 600)}>
            <span style={{ width: `${progress?.stage === 'complete' ? 100 : Math.min((((progress?.caseIndex || 0) * 100 + (progress?.stage === 'running' ? progress.completed : 0)) / 600) * 100, 100)}%` }} />
          </div>
          {progress?.stage === 'running' && <p className="hint">Message {progress.completed} of 100 in this test case.</p>}
          {progress?.stage === 'connecting' && <p className="hint">Opening {progress.completed} of {progress.total} additional connections.</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {finishedAt && <p className="hint">Last completed: {finishedAt}</p>}
        </section>

        {results.length > 0 && (
          <section className="card benchmark-results">
            <h2>Latency results</h2>
            <p className="hint">Send-to-receive latency, measured on this browser using one sender and one separate receiver.</p>
            <div className="table-scroll">
              <table className="benchmark-table">
                <thead><tr><th>Protocol</th><th>Extra clients</th><th>Average</th><th>p95</th><th>Min</th><th>Max</th></tr></thead>
                <tbody>
                  {results.map((item) => (
                    <tr key={`${item.protocol}-${item.extra_clients}`}>
                      <td>{PROTOCOLS[item.protocol]}</td>
                      <td>{item.extra_clients}</td>
                      <td>{formatMs(item.average_ms)}</td>
                      <td>{formatMs(item.p95_ms)}</td>
                      <td>{formatMs(item.min_ms)}</td>
                      <td>{formatMs(item.max_ms)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="card benchmark-notes">
          <h2>What the test measures</h2>
          <ul>
            <li><strong>Average:</strong> mean time between sending and receiving each message.</li>
            <li><strong>p95:</strong> 95th-percentile latency; 95% of measured messages arrived at or below this value.</li>
            <li><strong>Load:</strong> 5, 10 and 25 additional connected Socket.IO clients, held open during each protocol test.</li>
          </ul>
          <p className="hint">The extra load connections are Socket.IO clients for both protocol runs. This keeps the load test within browser connection limits; the message delivery path being compared remains Socket.IO versus HTTP POST + SSE.</p>
        </section>
      </div>
    </div>
  )
}
