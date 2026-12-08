// One import for the whole UI:  import { api } from '../api'
// Run `npm run dev:mock` to use the in-browser fake server, `npm run dev` for the real backend.
import { api as real } from './real.js'
import { api as mock } from './mock.js'

export const api = import.meta.env.VITE_MOCK === 'true' ? mock : real
export { ApiError } from './emitter.js'
