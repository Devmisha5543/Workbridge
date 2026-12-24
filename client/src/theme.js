export const THEME_STORAGE_KEY = 'workbridge_theme'

export function getInitialTheme() {
  if (typeof document !== 'undefined') {
    const preset = document.documentElement.dataset.theme
    if (preset === 'light' || preset === 'dark') {
      return preset
    }
  }
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') {
      return saved
    }
  } catch {
    // Ignore storage access errors
  }
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark'
  }
  return 'light'
}

export function applyTheme(theme) {
  const normalized = theme === 'dark' ? 'dark' : 'light'
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = normalized
    document.documentElement.style.colorScheme = normalized
  }
}

export function persistTheme(theme) {
  const normalized = theme === 'dark' ? 'dark' : 'light'
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, normalized)
  } catch {
    // Ignore storage access errors
  }
}
