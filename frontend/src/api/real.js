/*
 * REAL API: talks to the Express + Socket.IO backend.
 *
 * Two transports are used on purpose (this is the "two application-layer
 * protocols" part of the grading sheet):
 *   1. HTTP + JSON (REST)       -> login, register, history, settings
 *   2. Socket.IO (WebSocket)    -> live messages, live server stats
 *
 * The exact routes/events the backend must provide are listed in BACKEND_CONTRACT.md.
 */
import { io } from 'socket.io-client'
import { ApiError, createEmitter } from './emitter.js'

const PORT = 3000
const BASE = `http://${window.location.hostname}:${PORT}` // same host the page was loaded from, so phones on the Wi-Fi work
const bus = createEmitter()
let socket = null
let me = null // remembered after login/me() so we can attach sender_id

/** fetch wrapper: always sends the cookie, always returns parsed JSON or throws ApiError. */
async function request(method, path, body) {
  let res
  try {
    res = await fetch(BASE + path, {
      method,
      credentials: 'include', // needed so the httpOnly "remember_me" cookie is sent
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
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
    sender_username: m.sender_username ?? null,
    sender_nickname: m.sender_nickname ?? null,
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
      // The backend currently answers a wrong password with a 500. Show a useful text anyway.
      if (e.status === 401 || e.status === 500) throw new ApiError('Incorrect username or password.', 401)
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
  async getMessages(chatroomId, afterId = 0) {
    const rows = await request('GET', `/api/chatrooms/${chatroomId}/messages?after_id=${afterId}`)
    return rows.map(normalizeMessage)
  },
  createChatroom: ({ name, bio }) => request('POST', '/api/chatrooms', { name, bio }),
  addMember: (chatroomId, username) => request('POST', `/api/chatrooms/${chatroomId}/members`, { username }),
  getStats: () => request('GET', '/api/stats'),

  // ---------- live (Socket.IO) ----------
  connect() {
    if (socket) return
    socket = io(BASE, { withCredentials: true }) // auto-reconnects by itself
    socket.on('connect', () => bus.emit('connection', true))
    socket.on('disconnect', () => bus.emit('connection', false))
    socket.on('new_message', (m) => bus.emit('new_message', normalizeMessage(m)))
    socket.on('chatroom_added', (room) => bus.emit('chatroom_added', room))
    socket.on('server_stats', (s) => bus.emit('stats', s))
  },
  disconnect() {
    socket?.disconnect()
    socket = null
    bus.emit('connection', false)
  },
  isConnected: () => Boolean(socket?.connected),

  /**
   * Send one message and wait for the server's acknowledgement.
   * client_id lets the server ignore a retry of something it already saved (no duplicates).
   */
  sendMessage(chatroomId, content, clientId) {
    return new Promise((resolve, reject) => {
      if (!socket?.connected) return reject(new ApiError('Not connected.', 0))
      socket.timeout(5000).emit(
        'send_message',
        { sender_id: me?.user_id, chatroom_id: chatroomId, content, client_id: clientId },
        (err, res) => {
          if (err) return reject(new ApiError('No answer from the server.', 0)) // timeout -> retry later
          if (res && res.ok === false) return reject(new ApiError(res.error || 'Message rejected.', 400, 'rejected'))
          resolve(res?.message ? normalizeMessage(res.message) : null)
        },
      )
    })
  },

  on: bus.on,
}
