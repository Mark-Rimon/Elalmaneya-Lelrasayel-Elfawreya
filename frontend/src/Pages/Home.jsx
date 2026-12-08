import { useParams } from 'react-router-dom'
import ChatList from '../components/ChatList.jsx'
import MessagePane from '../components/MessagePane.jsx'

/*
 * The chat screen. On a desktop you see the list and the conversation side by side.
 * On a phone (CSS) only one is visible: "/" shows the list, "/c/:id" shows the conversation.
 */
export default function Home() {
  const { id } = useParams()
  const roomId = id ? Number(id) : null
  return (
    <div className={`shell ${roomId ? 'shell-open' : ''}`}>
      <ChatList />
      <main className="main">
        {roomId ? (
          <MessagePane key={roomId} roomId={roomId} />
        ) : (
          <div className="pane-empty">
            <p>Pick a chat on the left, or start a new one.</p>
          </div>
        )}
      </main>
    </div>
  )
}
