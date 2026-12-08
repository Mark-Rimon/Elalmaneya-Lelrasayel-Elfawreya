// Tiny event emitter so the UI can subscribe to "connection", "new_message", etc.
// without caring whether the events come from a real socket or from the mock.
export function createEmitter() {
  const handlers = new Map() // event name -> Set of functions

  return {
    /** Subscribe. Returns an unsubscribe function (use it in useEffect cleanup). */
    on(event, fn) {
      if (!handlers.has(event)) handlers.set(event, new Set())
      handlers.get(event).add(fn)
      return () => handlers.get(event)?.delete(fn)
    },
    emit(event, ...args) {
      handlers.get(event)?.forEach((fn) => fn(...args))
    },
  }
}

/** Error type used by both API implementations so the UI can show one message. */
export class ApiError extends Error {
  /**
   * @param {string} message  human-readable text shown to the user
   * @param {number} status   HTTP-like status (0 = network failure)
   * @param {string} [code]   'rejected' = server refused it, do not auto-retry
   */
  constructor(message, status = 0, code = '') {
    super(message)
    this.status = status
    this.code = code
  }
}
