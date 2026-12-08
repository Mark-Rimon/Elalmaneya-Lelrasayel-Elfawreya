import { api } from '../api'
import { useChat } from '../state/ChatContext.jsx'

// Shows whether the live connection is up. In mock mode it also lets you fake going offline for demos.
export default function ConnectionBadge() {
  const { connected } = useChat()
  return (
    <span className={`conn ${connected ? 'conn-up' : 'conn-down'}`} role="status">
      <span className="conn-dot" aria-hidden="true" />
      {connected ? 'Live' : 'Offline'}
      {api.canSimulateOffline && (
        <button type="button" className="conn-toggle" onClick={() => api.setOffline(connected)}>
          {connected ? 'Go offline' : 'Reconnect'}
        </button>
      )}
    </span>
  )
}
