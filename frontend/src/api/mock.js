/*
 * MOCK API: a fake server that lives inside the browser (localStorage).
 * Same function names and events as real.js, so no page needs to know the difference.
 *
 * Demo tricks:
 *  - Each browser TAB has its own login (sessionStorage) but all tabs share the data,
 *    so open two tabs, log in as two users, and chat in real time (BroadcastChannel).
 *  - "Echo Bot" answers in any chatroom it belongs to.
 *  - setOffline(true) simulates a dropped connection so you can show reconnect sync.
 */
import { ApiError, createEmitter } from './emitter.js'

const DB_KEY = 'elm_mock_db_v1'
const SESSION_KEY = 'elm_mock_session'
const bus = createEmitter()
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('elm_mock') : null
const wait = (ms = 80) => new Promise((r) => setTimeout(r, ms))

let offline = false
let connected = false
let statsTimer = null
const startedAt = Date.now()
const recent = [] // timestamps of recent messages, for messages_per_sec

// ---------- tiny database ----------
function seed() {
  const now = new Date().toISOString()
  return {
    users: [{ user_id: 1, username: 'echo-bot', nickname: 'Echo Bot', bio: 'Repeats whatever you say.', password: null }],
    rooms: [{ chatroom_id: 1, name: 'Lobby', bio: 'Everyone starts here.', members: [1], creator_id: 1 }],
    messages: [{ message_id: 1, chatroom_id: 1, sender_id: 1, content: 'Welcome to the Lobby. Say something and I will echo it.', sent_at: now, client_id: null }],
    seq: { user: 1, room: 1, message: 1 },
  }
}
function load() {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* fall through to a fresh database */ }
  const db = seed()
  save(db)
  return db
}
function save(db) {
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)) } catch { /* storage full or blocked */ }
}

const publicUser = (u) => ({ user_id: u.user_id, username: u.username, nickname: u.nickname, bio: u.bio })
const sessionId = () => Number(sessionStorage.getItem(SESSION_KEY)) || null

function requireUser(db) {
  const u = db.users.find((x) => x.user_id === sessionId())
  if (!u) throw new ApiError('Please log in.', 401)
  return u
}
function withSender(db, m) {
  const s = db.users.find((u) => u.user_id === m.sender_id)
  return { ...m, sender_username: s?.username ?? null, sender_nickname: s?.nickname ?? null }
}
function roomView(db, room) {
  const last = [...db.messages].reverse().find((m) => m.chatroom_id === room.chatroom_id)
  return {
    chatroom_id: room.chatroom_id,
    name: room.name,
    bio: room.bio,
    members: room.members.map((id) => publicUser(db.users.find((u) => u.user_id === id))),
    last_message: last ? withSender(db, last) : null,
  }
}

// ---------- realtime delivery ----------
function handleIncoming(event) {
  if (offline || !connected) return // a disconnected client misses live events (that is the point)
  const db = load()
  const meId = sessionId()
  if (!meId) return
  if (event.type === 'new_message') {
    const room = db.rooms.find((r) => r.chatroom_id === event.message.chatroom_id)
    if (room?.members.includes(meId)) bus.emit('new_message', event.message)
  } else if (event.type === 'chatroom_added' && event.user_id === meId) {
    bus.emit('chatroom_added', event.room)
  }
}
channel?.addEventListener('message', (e) => handleIncoming(e.data))
const broadcast = (event) => { channel?.postMessage(event); handleIncoming(event) }

function insertMessage(db, sender_id, chatroom_id, content, client_id = null) {
  db.seq.message += 1
  const m = { message_id: db.seq.message, chatroom_id, sender_id, content, sent_at: new Date().toISOString(), client_id }
  db.messages.push(m)
  save(db)
  recent.push(Date.now())
  const full = withSender(db, m)
  broadcast({ type: 'new_message', message: full })
  return full
}

// ---------- the API ----------
export const api = {
  mode: 'mock',
  canSimulateOffline: true,

  async register({ username, password, nickname, bio }) {
    await wait()
    const db = load()
    const name = username.trim().toLowerCase()
    if (name.length < 3 || /\s/.test(name)) throw new ApiError('Username needs 3+ characters and no spaces.', 400)
    if (password.length < 6) throw new ApiError('Password is too weak. Use at least 6 characters.', 400)
    if (db.users.some((u) => u.username === name)) throw new ApiError('That username is taken.', 409)
    db.seq.user += 1
    const user = { user_id: db.seq.user, username: name, nickname: nickname?.trim() || null, bio: bio?.trim() || null, password }
    db.users.push(user)
    db.rooms[0].members.push(user.user_id) // everyone joins the Lobby
    save(db)
    sessionStorage.setItem(SESSION_KEY, String(user.user_id))
    return publicUser(user)
  },
  async login(username, password) {
    await wait()
    const db = load()
    const u = db.users.find((x) => x.username === username.trim().toLowerCase())
    if (!u || u.password !== password) throw new ApiError('Incorrect username or password.', 401)
    sessionStorage.setItem(SESSION_KEY, String(u.user_id))
    return publicUser(u)
  },
  async me() {
    const u = load().users.find((x) => x.user_id === sessionId())
    return u ? publicUser(u) : null
  },
  async logout() {
    sessionStorage.removeItem(SESSION_KEY)
  },
  async updateProfile({ username, nickname, bio, password }) {
    await wait()
    const db = load()
    const u = requireUser(db)
    if (u.password !== password) throw new ApiError('Incorrect password.', 401)
    const name = (username || u.username).trim().toLowerCase()
    if (name.length < 3 || /\s/.test(name)) throw new ApiError('Username needs 3+ characters and no spaces.', 400)
    if (db.users.some((x) => x.username === name && x.user_id !== u.user_id)) throw new ApiError('That username is taken.', 409)
    Object.assign(u, { username: name, nickname: nickname?.trim() || null, bio: bio?.trim() || null })
    save(db)
    return publicUser(u)
  },
  async changePassword(oldPw, newPw) {
    await wait()
    const db = load()
    const u = requireUser(db)
    if (u.password !== oldPw) throw new ApiError('The old password is wrong.', 401)
    if (newPw.length < 6) throw new ApiError('New password is too weak. Use at least 6 characters.', 400)
    u.password = newPw
    save(db)
  },
  async searchUsers(q) {
    await wait(60)
    const db = load()
    const me = requireUser(db)
    const needle = q.trim().toLowerCase()
    return db.users
      .filter((u) => u.user_id !== me.user_id && (u.username.includes(needle) || (u.nickname || '').toLowerCase().includes(needle)))
      .slice(0, 8).map(publicUser)
  },

  async listChatrooms() {
    await wait(60)
    const db = load()
    const me = requireUser(db)
    return db.rooms.filter((r) => r.members.includes(me.user_id)).map((r) => roomView(db, r))
  },
  async getMessages(chatroomId, afterId = 0) {
    await wait(60)
    if (offline) throw new ApiError('Cannot reach the server.', 0)
    const db = load()
    const me = requireUser(db)
    const room = db.rooms.find((r) => r.chatroom_id === chatroomId)
    if (!room?.members.includes(me.user_id)) throw new ApiError('Not a member of this chatroom.', 403)
    let rows = db.messages.filter((m) => m.chatroom_id === chatroomId && m.message_id > afterId)
    if (!afterId) rows = rows.slice(-200) // same rule the real backend should follow
    return rows.map((m) => withSender(db, m))
  },
  async createChatroom({ name, bio }) {
    await wait()
    if (offline) throw new ApiError('Cannot reach the server.', 0)
    const db = load()
    const me = requireUser(db)
    db.seq.room += 1
    const room = { chatroom_id: db.seq.room, name: name?.trim() || 'New Chatroom', bio: bio?.trim() || null, members: [me.user_id], creator_id: me.user_id }
    db.rooms.push(room)
    save(db)
    return roomView(db, room)
  },
  async addMember(chatroomId, username) {
    await wait()
    if (offline) throw new ApiError('Cannot reach the server.', 0)
    const db = load()
    const me = requireUser(db)
    const room = db.rooms.find((r) => r.chatroom_id === chatroomId)
    if (!room?.members.includes(me.user_id)) throw new ApiError('Only members can add people.', 403)
    const target = db.users.find((u) => u.username === username.trim().toLowerCase())
    if (!target) throw new ApiError(`No user called ${username}.`, 404)
    if (room.members.includes(target.user_id)) throw new ApiError(`${username} is already in this chat.`, 409)
    room.members.push(target.user_id)
    save(db)
    broadcast({ type: 'chatroom_added', user_id: target.user_id, room: roomView(db, room) })
  },
  async runNetworkBenchmark() { throw new ApiError('Network benchmarking requires the real backend. Start the app with VITE_MOCK disabled.', 0) },

  async getStats() {
    const now = Date.now()
    while (recent.length && now - recent[0] > 10000) recent.shift()
    return {
      active_connections: connected ? 1 : 0,
      total_messages: load().messages.length,
      messages_per_sec: Number((recent.length / 10).toFixed(2)),
      avg_latency_ms: 4 + Math.round(Math.random() * 6),
      uptime_s: Math.round((now - startedAt) / 1000),
      protocols: ['mock'],
    }
  },

  connect() {
    if (connected) return
    connected = !offline
    bus.emit('connection', connected)
    statsTimer = setInterval(async () => connected && bus.emit('stats', await api.getStats()), 1000)
  },
  disconnect() {
    connected = false
    clearInterval(statsTimer)
    bus.emit('connection', false)
  },
  isConnected: () => connected,
  /** Demo only: pretend the Wi-Fi dropped / came back. */
  setOffline(value) {
    offline = value
    connected = !value
    bus.emit('connection', connected)
  },
  isOffline: () => offline,

  async sendMessage(chatroomId, content, clientId) {
    await wait(120)
    if (offline || !connected) throw new ApiError('Not connected.', 0)
    const db = load()
    const me = requireUser(db)
    const room = db.rooms.find((r) => r.chatroom_id === chatroomId)
    if (!room?.members.includes(me.user_id)) throw new ApiError('You are not in this chatroom.', 403, 'rejected')
    if (!content.trim()) throw new ApiError('Message is empty.', 400, 'rejected')
    // Idempotency: a retry with the same client_id returns the saved message instead of a duplicate.
    const existing = db.messages.find((m) => m.client_id === clientId && m.sender_id === me.user_id)
    if (existing) return withSender(db, existing)
    const saved = insertMessage(db, me.user_id, chatroomId, content, clientId)
    if (room.members.includes(1) && me.user_id !== 1) {
      setTimeout(() => insertMessage(load(), 1, chatroomId, `Echo: ${content}`), 700)
    }
    return saved
  },

  on: bus.on,
}
