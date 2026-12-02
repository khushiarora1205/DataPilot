const KEY = 'datapilot-last-result'
const MAX = 1_500_000

export function loadResult() {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.cleaned)) return null
    return parsed
  } catch {
    return null
  }
}

export function saveResult(result) {
  try {
    if (!result) {
      sessionStorage.removeItem(KEY)
      return
    }
    const json = JSON.stringify(result)
    if (json.length > MAX) {
      sessionStorage.removeItem(KEY)
      return
    }
    sessionStorage.setItem(KEY, json)
  } catch {
    try {
      sessionStorage.removeItem(KEY)
    } catch {
      /* ignore */
    }
  }
}
