// Shared Motion curves & transitions matching index.css design tokens
export const EASE_OUT = [0.23, 1, 0.32, 1]
export const EASE_IN_OUT = [0.77, 0, 0.175, 1]
export const EASE_DRAWER = [0.32, 0.72, 0, 1]

export const SPRING_NAV = {
  type: 'spring',
  duration: 0.28,
  bounce: 0,
}

export const TRANSITION_UI = {
  duration: 0.2,
  ease: EASE_OUT,
}

export const TRANSITION_FAST = {
  duration: 0.15,
  ease: EASE_OUT,
}

export const TRANSITION_EDITORIAL = {
  duration: 0.52,
  ease: EASE_OUT,
}

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.18,
}
