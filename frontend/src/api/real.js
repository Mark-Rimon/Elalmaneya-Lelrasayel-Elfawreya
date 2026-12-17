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



const waitForConnection = (promise, timeoutMs = 10000, label = 'connection') => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`Timed out opening ${label}.`)), timeoutMs)
  promise.then((value) => { clearTimeout(timer); resolve(value) }, (error) => { clearTimeout(timer); reject(error) })
})

function openBenchmarkSocket() {
  // Disable automatic reconnection for benchmark clients: a failed load client
  // should fail the test clearly instead of reconnecting in the background.
  const client = io(BASE, {
    withCredentials: true,
    transports: ['websocket'],
    reconnection: false,
    timeout: 20000,
  })
  return waitForConnection(new Promise((resolve, reject) => {
    client.once('connect', resolve)
    client.once('connect_error', (error) => {
      const detail = error?.message || 'Unknown Socket.IO connection error.'
      reject(new Error(`Socket.IO connection failed: ${detail}`))
    })
  }), 20000, 'Socket.IO connection').then(() => client).catch((error) => {
    client.disconnect()
    throw error
  })
}

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

async function openBenchmarkSse(onMessage = () => {}) {
  const controller = new AbortController()
  let response
  try {
    response = await waitForConnection(fetch(`${BASE}/api/events`, {
      credentials: 'include',
      headers: { Accept: 'text/event-stream' },
      cache: 'no-store',
      signal: controller.signal,
    }), 10000, 'SSE stream')
  } catch (error) {
    controller.abort()
    throw error
  }
  if (!response.ok || !response.body) {
    controller.abort()
    throw new Error(`Could not open SSE stream (${response.status}).`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let closed = false
  const pump = async () => {
    try {
      while (!closed) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const blocks = buffer.split(/\r?\n\r?\n/)
        buffer = blocks.pop() || ''
        for (const block of blocks) {
          const eventName = block.match(/^event:\s*(.+)$/m)?.[1]
          const data = block.match(/^data:\s*(.+)$/m)?.[1]
          if (eventName === 'new_message' && data) {
            try { onMessage(JSON.parse(data)) } catch { /* ignore malformed event */ }
          }
        }
      }
    } catch (error) {
      if (!closed && error.name !== 'AbortError') console.warn('Benchmark SSE stream ended:', error)
    }
  }
  pump()
  return {
    close() {
      closed = true
      controller.abort()
      reader.cancel().catch(() => {})
    },
  }
}

function waitForBenchmarkMessage(waiters, clientId) {
  let timer
  const promise = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      waiters.delete(clientId)
      reject(new Error('Timed out waiting for the receiving client.'))
    }, 10000)
    waiters.set(clientId, (message) => {
      clearTimeout(timer)
      waiters.delete(clientId)
      resolve({ message, receivedAt: performance.now() })
    })
  })
  return {
    promise,
    cancel() {
      clearTimeout(timer)
      waiters.delete(clientId)
    },
  }
}

function benchmarkSummary(samples) {
  const sorted = [...samples].sort((a, b) => a - b)
  return {
    average_ms: Number((samples.reduce((sum, value) => sum + value, 0) / samples.length).toFixed(2)),
    p95_ms: Number(sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(2)),
    min_ms: Number(sorted[0].toFixed(2)),
    max_ms: Number(sorted[sorted.length - 1].toFixed(2)),
    samples: samples.length,
  }
}

async function runProtocolCase(protocol, extraClients, chatroomId, onProgress, caseIndex) {
  const waiters = new Map()
  const samples = []
  const sockets = []
  let senderSocket = null
  let receiverSocket = null
  let senderSse = null
  let receiverSse = null

  const receive = (message) => {
    if (message?.client_id && waiters.has(message.client_id)) waiters.get(message.client_id)(message)
  }

  try {
    if (protocol === 'socketio') {
      senderSocket = await openBenchmarkSocket()
      receiverSocket = await openBenchmarkSocket()
      receiverSocket.on('new_message', receive)
    } else {
      senderSse = await openBenchmarkSse()
      receiverSse = await openBenchmarkSse(receive)
    }

    // Use Socket.IO connections as background load clients for both cases. This avoids
    // browser per-origin EventSource connection limits while keeping the tested message
    // delivery path (Socket.IO vs HTTP POST + SSE) independent.
    let connectedLoadClients = 0
    // Open load connections gradually rather than launching 10/50 handshakes
    // at once. This avoids a connection burst on the browser, Docker bridge,
    // and Node server, while keeping every established client connected for
    // the full measurement phase.
    for (let index = 0; index < extraClients; index += 1) {
      let client
      try {
        client = await openBenchmarkSocket()
      } catch (error) {
        throw new Error(`Could not establish load connection ${index + 1}/${extraClients}: ${error.message}`)
      }
      sockets.push(client)
      connectedLoadClients += 1
      onProgress({ stage: 'connecting', protocol, extraClients, completed: connectedLoadClients, total: extraClients, caseIndex })
      // A small pause spaces out handshakes without materially changing the
      // steady-state load measured by the subsequent 100 messages.
      if (index < extraClients - 1) await pause(100)
    }

    for (let i = 0; i < 100; i += 1) {
      const randomPart = window.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)
      const clientId = `benchmark-${Date.now()}-${caseIndex}-${i}-${randomPart}`
      const receipt = waitForBenchmarkMessage(waiters, clientId)
      const started = performance.now()
      const content = `[Network benchmark] ${protocol} sample ${i + 1}/100`

      try {
      if (protocol === 'socketio') {
        await new Promise((resolve, reject) => {
          senderSocket.timeout(10000).emit('send_message', {
            chatroom_id: chatroomId,
            client_id: clientId,
            content,
          }, (error, result) => {
            if (error) reject(new Error('Socket.IO send acknowledgement timed out.'))
            else if (result?.ok === false) reject(new Error(result.error || 'Socket.IO message rejected.'))
            else resolve()
          })
        })
      } else {
        const response = await fetch(`${BASE}/api/chatrooms/${chatroomId}/messages`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ client_id: clientId, content }),
        })
        if (!response.ok) {
          const body = await response.json().catch(() => ({}))
          throw new Error(body.error || `HTTP send failed (${response.status}).`)
        }
      }

      const arrival = await receipt.promise
      samples.push(arrival.receivedAt - started)
      } catch (error) {
        receipt.cancel()
        throw error
      }
      onProgress({ stage: 'running', protocol, extraClients, completed: i + 1, total: 100, caseIndex })
    }
    return { protocol, extra_clients: extraClients, ...benchmarkSummary(samples) }
  } finally {
    senderSocket?.disconnect()
    receiverSocket?.disconnect()
    senderSse?.close()
    receiverSse?.close()
    sockets.forEach((socket) => socket.disconnect())
    waiters.clear()
  }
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
  deleteAccount: (password) => request('DELETE', '/api/me', { password }),
  editChatroom: (id, changes) => request('PATCH', `/api/chatrooms/${id}`, changes),
  deleteChatroom: (id) => request('DELETE', `/api/chatrooms/${id}`),
  setAdmin: (id, username, admin) => request('PUT', `/api/chatrooms/${id}/admins`, { username, admin }),
  editMessage: (id, content) => request('PATCH', `/api/messages/${id}`, { content }),
  deleteMessage: (id) => request('DELETE', `/api/messages/${id}`),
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
  async runNetworkBenchmark(onProgress = () => {}) {
    const rooms = await request('GET', '/api/chatrooms/mine')
    let room = rooms.find((item) => item.name === 'Network Benchmark')
    if (!room) room = await request('POST', '/api/chatrooms', { name: 'Network Benchmark', bio: 'Dedicated room for network performance tests.' })

    const results = []
    const cases = [
      ['socketio', 5], ['socketio', 10], ['socketio', 25],
      ['http+sse', 5], ['http+sse', 10], ['http+sse', 25],
    ]
    for (let index = 0; index < cases.length; index += 1) {
      const [protocol, extraClients] = cases[index]
      onProgress({ stage: 'starting', protocol, extraClients, completed: 0, total: 100, caseIndex: index, casesTotal: cases.length })
      const result = await runProtocolCase(protocol, extraClients, room.chatroom_id, onProgress, index)
      results.push(result)
    }
    return { results, chatroomName: room.name, messagesPerCase: 100 }
  },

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
      listen('message_changed', (c) => bus.emit('message_changed', c))
      listen('rooms_changed', () => bus.emit('rooms_changed'))
      listen('server_stats', (s) => bus.emit('stats', withLatency(s)))
      return
    }

    socket = io(BASE, { withCredentials: true }) // auto-reconnects by itself
    socket.on('connect', () => bus.emit('connection', true))
    socket.on('disconnect', () => bus.emit('connection', false))
    socket.on('new_message', (m) => bus.emit('new_message', normalizeMessage(m)))
    socket.on('chatroom_added', (room) => bus.emit('chatroom_added', room))
    socket.on('message_changed', (c) => bus.emit('message_changed', c))
    socket.on('rooms_changed', () => bus.emit('rooms_changed'))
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
