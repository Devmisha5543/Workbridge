const TOKEN_KEY = 'workbridge_token'
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
let unauthorizedHandler = null
let lastUnauthorizedToken = null

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null
  lastUnauthorizedToken = null
}

export function getToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token)
      lastUnauthorizedToken = null
    } else {
      window.localStorage.removeItem(TOKEN_KEY)
    }
  } catch {
    // Ignore storage errors (e.g. restricted private browsing contexts)
  }
}

function shouldNotifyUnauthorized(path, method = 'GET') {
  let pathname = String(path).split(/[?#]/, 1)[0]
  try {
    pathname = new URL(path, 'http://workbridge.local').pathname
  } catch {
    // Keep the path text when it is not a valid URL.
  }
  pathname = pathname.replace(/\/$/, '')
  if (['/api/login', '/api/register', '/api/me/password'].includes(pathname)) {
    return false
  }
  return !(pathname === '/api/me' && method.toUpperCase() === 'DELETE')
}

function notifyUnauthorized(path, method, headers) {
  const authorization = headers.get('Authorization') || ''
  if (!authorization.startsWith('Bearer ') || !unauthorizedHandler) return
  const token = authorization.slice(7).trim()
  if (!token || token === lastUnauthorizedToken || !shouldNotifyUnauthorized(path, method)) {
    return
  }
  lastUnauthorizedToken = token
  try {
    unauthorizedHandler()
  } catch (err) {
    console.error('Unauthorized handler error:', err)
  }
}

export function clearToken() {
  try {
    window.localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Ignore storage errors
  }
}

export async function apiRequest(path, options = {}) {
  const { skipUnauthorizedHandler = false, ...fetchOptions } = options
  const headers = new Headers(fetchOptions.headers || {})
  const token = getToken()

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const isFormData =
    typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData

  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...fetchOptions,
    headers,
  })

  const rawText = await response.text()
  let data = null

  if (rawText) {
    try {
      data = JSON.parse(rawText)
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    if (response.status === 401 && !skipUnauthorizedHandler) {
      notifyUnauthorized(path, fetchOptions.method || 'GET', headers)
    }
    const error = new Error(data?.error || 'Request failed')
    error.status = response.status
    throw error
  }

  return data
}

export async function apiFetchBlob(path, options = {}) {
  const { skipUnauthorizedHandler = false, ...fetchOptions } = options
  const headers = new Headers(fetchOptions.headers || {})
  const token = getToken()

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...fetchOptions,
    headers,
    cache: 'no-store',
  })

  if (!response.ok) {
    if (response.status === 401 && !skipUnauthorizedHandler) {
      notifyUnauthorized(path, fetchOptions.method || 'GET', headers)
    }
    const rawText = await response.text()
    let data = null

    if (rawText) {
      try {
        data = JSON.parse(rawText)
      } catch {
        data = null
      }
    }

    const error = new Error(data?.error || 'Could not load file')
    error.status = response.status
    throw error
  }

  return response.blob()
}

export async function apiDownload(path, fallbackFilename = 'download') {
  const blob = await apiFetchBlob(path)
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = fallbackFilename || 'download'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl)
  }, 1000)
}
