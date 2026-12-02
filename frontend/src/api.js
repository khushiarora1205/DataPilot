// Talks to the server. Every function returns parsed JSON or throws an ApiError.

export const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')

export class ApiError extends Error {
  // kind: 'network' (server not reachable), 'timeout', 'cancelled', or 'http' (the server answered with an error)
  constructor(message, { kind = 'http', status = 0 } = {}) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}

function describeDetail(detail) {
  if (typeof detail === 'string') return detail
  // FastAPI validation errors arrive as a list of { msg, loc }
  if (Array.isArray(detail)) return detail.map((d) => d?.msg ?? String(d)).join('; ')
  return 'The server returned an error.'
}

async function request(path, { method = 'POST', body, json, timeoutMs = 300000, signal } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort('timeout'), timeoutMs)
  const forwardAbort = () => controller.abort('cancelled')
  if (signal) {
    if (signal.aborted) forwardAbort()
    else signal.addEventListener('abort', forwardAbort, { once: true })
  }

  const init = { method, signal: controller.signal }
  if (json !== undefined) {
    init.headers = { 'Content-Type': 'application/json' }
    init.body = JSON.stringify(json)
  } else if (body !== undefined) {
    init.body = body // FormData: the browser sets the multipart header itself
  }

  let response
  try {
    response = await fetch(`${API_URL}${path}`, init)
  } catch (err) {
    if (controller.signal.aborted) {
      if (controller.signal.reason === 'timeout') {
        throw new ApiError('The request took too long.', { kind: 'timeout' })
      }
      throw new ApiError('Cancelled.', { kind: 'cancelled' })
    }
    throw new ApiError("Can't connect to the server.", { kind: 'network' })
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', forwardAbort)
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    /* not JSON */
  }

  if (!response.ok) {
    throw new ApiError(describeDetail(data?.detail), { kind: 'http', status: response.status })
  }
  return data
}

/**
 * Turns an error into what a person should read. Messages about the person's own input are shown as they are;
 * anything that comes from inside the server is replaced by `fallback` and kept under `details`.
 */
export function explainError(err, fallback) {
  if (err?.kind === 'network') return { message: "Can't connect to the server. Make sure it's running, then try again." }
  if (err?.kind === 'timeout') {
    return { message: 'This is taking longer than expected. Try a smaller file, or try again in a moment.' }
  }
  if (err?.kind === 'http' && err.status >= 400 && err.status < 500 && err.status !== 422) return { message: err.message }
  return { message: fallback, details: err?.message }
}

export const getHealth = (signal) => request('/health', { method: 'GET', timeoutMs: 5000, signal })

export function cleanFile(file, { signal } = {}) {
  const form = new FormData()
  form.append('file', file, file.name)
  return request('/clean-data', { body: form, signal })
}

export const cleanDatabase = (dbUrl, query, { signal } = {}) =>
  request('/clean-db', { json: { db_url: dbUrl, query }, signal })

export const cleanApi = (apiUrl, { signal } = {}) => request('/clean-api', { json: { api_url: apiUrl }, signal })

export const explainData = (records, { signal } = {}) =>
  request('/analyze', { json: { data: records }, timeoutMs: 120000, signal })
