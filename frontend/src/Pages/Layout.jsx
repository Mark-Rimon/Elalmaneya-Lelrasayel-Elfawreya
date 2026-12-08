import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../state/AuthContext.jsx'
import { ChatProvider } from '../state/ChatContext.jsx'

/** Guard for every page except /login: no user -> go to login. Starts the live connection once logged in. */
export default function Layout() {
  const { user } = useAuth()
  if (user === undefined) return <div className="splash">Elalmaneya</div>
  if (user === null) return <Navigate to="/login" replace />
  // key = user id, so switching accounts throws away the previous account's chat state
  return (
    <ChatProvider key={user.user_id}>
      <Outlet />
    </ChatProvider>
  )
}
