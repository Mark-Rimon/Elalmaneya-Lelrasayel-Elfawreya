/*
 * REAL API: talks to the Express + Socket.IO backend.
 *
 * Messages can travel over TWO application-layer protocols (chosen in Settings):
 *   1. 'socketio' -> Socket.IO over WebSocket: we emit 'send_message' and the server
 *                    answers with an acknowledgement; it pushes 'new_message' events.
 *   2. 'http'     -> HTTP + Server-Sent Events: each message is a POST with a JSON body;
 *                    the server pushes events down one long-lived GET /api/events.
 * Both carry the same JSON fields, so users on different protocols can still chat.
 * Accounts, chat lists and history always use HTTP + JSON.
 * The server side of these routes is in backend/src/routes.ts and listeners.ts.
 */
import { io } from 'socket.io-client'
import { ApiError, createEmitter } from './emitter.js'

const PORT = 3000
const BASE = `http://${window.location.hostname}:${PORT}` // same host the page was loaded from, so phones on the Wi-Fi work
const bus = createEmitter()
let socket = null
let stream = null // the SSE connection, used instead of the socket in 'http' mode
let me = null // remembered after login/me() so we can attach sender_id

const PROTOCOL_KEY = 'elm_protocol'
export const getProtocol = () => (localStorage.getItem(PROTOCOL_KEY) === 'http' ? 'http' : 'socketio')
export const setProtocol = (value) => localStorage.setItem(PROTOCOL_KEY, value)

// how long the last 50 sends took (send -> server confirmation), shown on the stats page
const sendTimes = []
function recordSendTime(started) {
  sendTimes.push(performance.now() - started)
  if (sendTimes.length > 50) sendTimes.shift()
}
function withLatency(stats) {
  if (!sendTimes.length) return stats
  const average = sendTimes.reduce((sum, t) => sum + t, 0) / sendTimes.length
  return { ...stats, avg_latency_ms: Number(average.toFixed(1)) }
}

/** fetch wrapper: always sends the cookie, always returns parsed JSON or throws ApiError. */
async function request(method, path, body, signal) {
  let res
  try {
    res = await fetch(BASE + path, {
      method,
      credentials: 'include', // needed so the httpOnly "remember_me" cookie is sent
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch {
    throw new ApiError('Cannot reach the server. Check that you are on the same Wi-Fi as the laptop.', 0)
  }
  const isJson = (res.headers.get('content-type') || '').includes('json')
  const data = isJson ? await res.json().catch(() => null) : null
  if (!res.ok) {
    const text = (data && (data.error || data.message)) || (typeof data === 'string' ? data : null)
    throw new ApiError(text || `Request failed (${res.status})`, res.status)
  }
  return data
}

/** Backend stores date and time separately (UTC). Turn them into one ISO string. */
function normalizeMessage(m) {
  return {
    message_id: m.message_id,
    chatroom_id: m.chatroom_id,
    sender_id: m.sender_id,
    // the server calls these username / nickname on messages
    sender_username: m.sender_username ?? m.username ?? null,
    sender_nickname: m.sender_nickname ?? m.nickname ?? null,
    content: m.content,
    sent_at: m.sent_at ?? (m.exchange_date ? `${m.exchange_date}T${m.exchange_time}Z` : new Date().toISOString()),
    client_id: m.client_id ?? null,
  }
}

export const api = {
  mode: 'real',
  canSimulateOffline: false,

  // ---------- accounts (HTTP) ----------
  async login(username, password) {
    try {
      await request('POST', '/login', { username, password })
    } catch (e) {
      if (e.status === 401) throw new ApiError('Incorrect username or password.', 401)
      throw e
    }
    me = await request('GET', '/api/me')
    return me
  },
  async register({ username, password, nickname, bio }) {
    await request('POST', '/register', { username, password, nickname, bio })
    me = await request('GET', '/api/me')
    return me
  },
  async me() {
    try {
      me = await request('GET', '/api/me')
      return me
    } catch (e) {
      if (e.status === 401) return null // not logged in is a normal answer, not an error
      throw e
    }
  },
  async logout(all = false) {
    await request('POST', '/logout', { all })
    me = null
  },
  async updateProfile({ username, nickname, bio, password }) {
    me = await request('PATCH', '/api/me', { username, nickname, bio, password })
    return me
  },
  async changePassword(old_password, new_password) {
    await request('POST', '/api/me/password', { old_password, new_password })
  },
  async searchUsers(q) {
    return request('GET', `/api/users/search?q=${encodeURIComponent(q)}`)
  },

  // ---------- chatrooms + history (HTTP) ----------
  listChatrooms: () => request('GET', '/api/chatrooms/mine'),
  // no afterId = first load (newest 200). With afterId = everything missed since then.
  async getMessages(chatroomId, afterId) {
    const query = afterId === undefined ? '' : `?after_id=${afterId}`
    const rows = await request('GET', `/api/chatrooms/${chatroomId}/messages${query}`)
    return rows.map(normalizeMessage)
  },
  createChatroom: ({ name, bio }) => request('POST', '/api/chatrooms', { name, bio }),
  addMember: (chatroomId, username) => request('POST', `/api/chatrooms/${chatroomId}/members`, { username }),
  getStats: async () => withLatency(await request('GET', '/api/stats')),

  // ---------- live (Socket.IO or HTTP + SSE) ----------
  connect() {
    if (socket || stream) return

    if (getProtocol() === 'http') {
      // the browser reconnects an EventSource by itself after a network drop
      stream = new EventSource(`${BASE}/api/events`, { withCredentials: true })
      stream.onopen = () => bus.emit('connection', true)
      stream.onerror = () => bus.emit('connection', false)
      const listen = (name, fn) => stream.addEventListener(name, (e) => fn(JSON.parse(e.data)))
      listen('new_message', (m) => bus.emit('new_message', normalizeMessage(m)))
      listen('chatroom_added', (room) => bus.emit('chatroom_added', room))
      listen('server_stats', (s) => bus.emit('stats', withLatency(s)))
      return
    }

    socket = io(BASE, { withCredentials: true }) // auto-reconnects by itself
    socket.on('connect', () => bus.emit('connection', true))
    socket.on('disconnect', () => bus.emit('connection', false))
    socket.on('new_message', (m) => bus.emit('new_message', normalizeMessage(m)))
    socket.on('chatroom_added', (room) => bus.emit('chatroom_added', room))
    socket.on('server_stats', (s) => bus.emit('stats', withLatency(s)))
  },
  disconnect() {
    socket?.disconnect()
    socket = null
    stream?.close()
    stream = null
    bus.emit('connection', false)
  },
  isConnected: () => Boolean(socket?.connected) || stream?.readyState === 1, // 1 = EventSource.OPEN

  /**
   * Send one message and wait for the server's acknowledgement.
   * client_id lets the server ignore a retry of something it already saved (no duplicates).
   */
  sendMessage(chatroomId, content, clientId) {
    const started = performance.now()

    if (getProtocol() === 'http') {
      if (stream?.readyState !== 1) return Promise.reject(new ApiError('Not connected.', 0))
      return request(
        'POST',
        `/api/chatrooms/${chatroomId}/messages`,
        { content, client_id: clientId },
        AbortSignal.timeout(5000),
      ).then(
        (saved) => {
          recordSendTime(started)
          return normalizeMessage(saved)
        },
        (e) => {
          // 4xx = the server refused it; anything else is retried later
          if (e.status >= 400 && e.status < 500) throw new ApiError(e.message, e.status, 'rejected')
          throw e
        },
      )
    }

    return new Promise((resolve, reject) => {
      if (!socket?.connected) return reject(new ApiError('Not connected.', 0))
      socket.timeout(5000).emit(
        'send_message',
        { sender_id: me?.user_id, chatroom_id: chatroomId, content, client_id: clientId },
        (err, res) => {
          if (err) return reject(new ApiError('No answer from the server.', 0)) // timeout -> retry later
          if (res && res.ok === false) return reject(new ApiError(res.error || 'Message rejected.', 400, 'rejected'))
          recordSendTime(started)
          resolve(res?.message ? normalizeMessage(res.message) : null)
        },
      )
    })
  },

  on: bus.on,
}
