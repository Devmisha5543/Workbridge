import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { apiRequest } from '../api.js'
import { formatRelativeTime } from '../format.js'
import { EASE_OUT } from '../motionTokens.js'
import { IconBell, IconX } from './Icons.jsx'

export function NotificationsMenu({ refreshTrigger = 0, onNavigateNotification }) {
  const containerRef = useRef(null)
  const triggerRef = useRef(null)
  const popoverRef = useRef(null)

  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [markingAll, setMarkingAll] = useState(false)
  const [dismissingId, setDismissingId] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function loadNotifications(silent = true) {
      if (!silent) setLoading(true)
      try {
        const data = await apiRequest('/api/notifications?limit=30')
        if (cancelled) return
        setNotifications(
          Array.isArray(data?.notifications) ? data.notifications : []
        )
        setUnreadCount(Number(data?.unread_count || 0))
        setError('')
      } catch (err) {
        if (cancelled) return
        if (err?.status !== 401) {
          setError('Could not load notifications.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadNotifications(refreshTrigger > 0)

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadNotifications(true)
      }
    }, 30000)

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        loadNotifications(true)
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [refreshTrigger])

  useEffect(() => {
    if (!open) return undefined

    function handleClickOutside(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false)
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        requestAnimationFrame(() => triggerRef.current?.focus())
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  async function handleToggleOpen() {
    const next = !open
    setOpen(next)
    if (next) {
      try {
        const data = await apiRequest('/api/notifications?limit=30')
        setNotifications(
          Array.isArray(data?.notifications) ? data.notifications : []
        )
        setUnreadCount(Number(data?.unread_count || 0))
        setError('')
      } catch (err) {
        if (err?.status !== 401) {
          setError('Could not load notifications.')
        }
      } finally {
        setLoading(false)
      }
    }
  }

  async function handleMarkAllRead() {
    if (markingAll || unreadCount === 0) return
    setMarkingAll(true)
    setError('')
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' })
      setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })))
      setUnreadCount(0)
    } catch {
      setError('Could not mark notifications as read.')
    } finally {
      setMarkingAll(false)
    }
  }

  async function handleDismiss(event, notificationId) {
    event.stopPropagation()
    if (dismissingId !== null) return
    setDismissingId(notificationId)
    setError('')
    try {
      const data = await apiRequest(`/api/notifications/${notificationId}`, {
        method: 'DELETE',
      })
      setNotifications((prev) =>
        prev.filter((item) => item.id !== notificationId)
      )
      setUnreadCount(Number(data?.unread_count ?? 0))
    } catch {
      setError('Could not dismiss notification.')
    } finally {
      setDismissingId(null)
    }
  }

  async function handleOpenNotification(notification) {
    if (!notification.is_read) {
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notification.id ? { ...item, is_read: true } : item
        )
      )
      setUnreadCount((prev) => Math.max(0, prev - 1))
      apiRequest(`/api/notifications/${notification.id}/read`, {
        method: 'PATCH',
      })
        .then((data) => {
          if (typeof data?.unread_count === 'number') {
            setUnreadCount(data.unread_count)
          }
        })
        .catch(() => {
          // Keep navigation smooth even if read sync fails
        })
    }

    setOpen(false)
    onNavigateNotification?.(notification)
  }

  const bellLabel =
    unreadCount > 0
      ? `Notifications (${unreadCount} unread)`
      : 'Notifications'

  return (
    <div ref={containerRef} className="notif-menu-wrap">
      <button
        ref={triggerRef}
        type="button"
        className="topbar-icon-btn notif-trigger"
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="notifications-popover"
        aria-label={bellLabel}
        title={bellLabel}
      >
        <IconBell size={17} />
        {unreadCount > 0 ? (
          <span className="notif-unread-dot" aria-hidden="true" />
        ) : null}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            ref={popoverRef}
            id="notifications-popover"
            role="dialog"
            aria-label="Notifications"
            className="notif-popover"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.985 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
          >
            <div className="notif-popover-head">
              <div className="notif-popover-title-row">
                <h2 className="notif-popover-title">Notifications</h2>
                {unreadCount > 0 ? (
                  <span className="notif-count-label tabular-nums">
                    {unreadCount} unread
                  </span>
                ) : null}
              </div>

              {unreadCount > 0 ? (
                <button
                  type="button"
                  className="row-link-btn"
                  onClick={handleMarkAllRead}
                  disabled={markingAll}
                >
                  {markingAll ? 'Marking…' : 'Mark all read'}
                </button>
              ) : null}
            </div>

            {error ? (
              <p className="notif-error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="notif-list-wrap">
              {loading ? (
                <div className="notif-empty">
                  <span className="spinner spinner-dark" aria-hidden="true" />
                  <span>Loading notifications…</span>
                </div>
              ) : notifications.length === 0 ? (
                <div className="notif-empty">
                  <p className="notif-empty-title">No notifications yet</p>
                  <p className="notif-empty-copy">
                    Updates for jobs, proposals, hires, and milestones appear
                    here.
                  </p>
                </div>
              ) : (
                <ul className="notif-list">
                  {notifications.map((item) => {
                    const isDismissing = dismissingId === item.id
                    return (
                      <li
                        key={item.id}
                        className={`notif-item${
                          item.is_read ? '' : ' is-unread'
                        }`}
                      >
                        <button
                          type="button"
                          className="notif-item-btn"
                          onClick={() => handleOpenNotification(item)}
                        >
                          <span
                            className={`notif-item-dot${
                              item.is_read ? ' is-read' : ''
                            }`}
                            aria-hidden="true"
                          />
                          <span className="notif-item-content">
                            <span className="notif-item-top">
                              <span className="notif-item-title">
                                {item.title}
                              </span>
                              <span className="notif-item-time tabular-nums">
                                {formatRelativeTime(item.created_at)}
                              </span>
                            </span>
                            <span className="notif-item-msg">
                              {item.message}
                            </span>
                          </span>
                        </button>

                        <button
                          type="button"
                          className="notif-dismiss-btn"
                          onClick={(e) => handleDismiss(e, item.id)}
                          disabled={isDismissing}
                          aria-label={`Dismiss notification: ${item.title}`}
                          title="Dismiss"
                        >
                          <IconX size={13} />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
