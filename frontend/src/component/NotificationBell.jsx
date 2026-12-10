import { useCallback, useEffect, useRef, useState } from "react"
import { Bell, CheckCheck, LoaderCircle, PackageCheck, X } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { getNotifications, markAllNotificationsRead, markNotificationRead } from "../api/api"
import { useFormContext } from "../context/useFormContext"
import "../styles/notification-center.css"

function getErrorMessage(error) {
  return error.response?.data?.message || error.message || "Could not load notifications."
}

function NotificationBell() {
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const containerRef = useRef(null)
  const navigate = useNavigate()
  const { refreshStatus } = useFormContext()

  const loadNotifications = useCallback(async () => {
    try {
      const { data } = await getNotifications()
      if (!data?.data || !Array.isArray(data.data.notifications) || !Number.isInteger(data.data.unreadCount)) {
        throw new Error("The notifications response was incomplete.")
      }
      setNotifications(data.data.notifications)
      setUnreadCount(data.data.unreadCount)
      setError("")
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const initialLoadId = window.setTimeout(() => void loadNotifications(), 0)
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadNotifications()
    }, 30000)
    return () => {
      window.clearTimeout(initialLoadId)
      window.clearInterval(intervalId)
    }
  }, [loadNotifications])

  useEffect(() => {
    if (!open) return undefined

    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) setOpen(false)
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [open])

  async function handleMarkAllRead() {
    setSaving(true)
    setError("")
    try {
      await markAllNotificationsRead()
      setNotifications((current) => current.map((notification) => ({ ...notification, isRead: true })))
      setUnreadCount(0)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  async function handleNotificationClick(notification) {
    setError("")
    if (!notification.isRead) {
      setSaving(true)
      try {
        await markNotificationRead(notification.id)
        setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, isRead: true } : item))
        setUnreadCount((current) => Math.max(0, current - 1))
      } catch (requestError) {
        setError(getErrorMessage(requestError))
        setSaving(false)
        return
      }
      setSaving(false)
    }
    setOpen(false)
    if (notification.type === "VERIFICATION_UPDATE") {
      await refreshStatus()
      navigate("/verification")
    } else if (notification.type === "REMINDER") {
      navigate(`/inventory/${notification.referenceId}`)
    } else {
      navigate("/inbox", { state: { threadId: notification.referenceId } })
    }
  }

  return (
    <div className="notification-center" ref={containerRef}>
      <button
        type="button"
        className="dashboard-icon-button notification-center-trigger"
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!open) void loadNotifications()
          setOpen((current) => !current)
        }}
      >
        <Bell size={19} aria-hidden="true" />
        {unreadCount > 0 && <span className="notification-center-count">{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </button>

      {open && (
        <section className="notification-center-panel" role="dialog" aria-modal="false" aria-labelledby="notification-center-title">
          <header className="notification-center-header">
            <div>
              <h2 id="notification-center-title">Notifications</h2>
              <p>{unreadCount ? `${unreadCount} unread` : "You're all caught up"}</p>
            </div>
            <div className="notification-center-actions">
              {unreadCount > 0 && (
                <button type="button" onClick={handleMarkAllRead} disabled={saving} aria-label="Mark all notifications as read">
                  <CheckCheck size={17} aria-hidden="true" />
                </button>
              )}
              <button type="button" onClick={() => setOpen(false)} aria-label="Close notifications">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </header>

          {error && (
            <div className="notification-center-error" role="alert">
              <span>{error}</span>
              <button type="button" onClick={() => void loadNotifications()}>Retry</button>
            </div>
          )}

          {loading ? (
            <p className="notification-center-state" role="status"><LoaderCircle size={17} aria-hidden="true" /> Loading notifications...</p>
          ) : notifications.length ? (
            <ul className="notification-center-list">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <button
                    type="button"
                    className={`notification-center-item${notification.isRead ? "" : " is-unread"}`}
                    onClick={() => void handleNotificationClick(notification)}
                    disabled={saving}
                  >
                    <span className="notification-center-item-icon"><PackageCheck size={18} aria-hidden="true" /></span>
                    <span className="notification-center-item-copy">
                      <strong>{notification.title}</strong>
                      <span>{notification.message}</span>
                      <time dateTime={notification.createdAt}>{new Date(notification.createdAt).toLocaleString()}</time>
                    </span>
                    {!notification.isRead && <span className="notification-center-unread-dot" aria-label="Unread" />}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            !error && <p className="notification-center-state">New updates will appear here.</p>
          )}
        </section>
      )}
    </div>
  )
}

export default NotificationBell
