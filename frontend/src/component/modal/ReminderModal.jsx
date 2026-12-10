import { useEffect, useState } from "react"
import { BellRing, CalendarDays, X } from "lucide-react"
import { saveInventoryReminder } from "../../api/api"
import "../../styles/inventory.css"

function localDateString(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function isValidDateString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

function ReminderModal({ item, reminder: existingReminder, onClose, onSaved }) {
  const [reminderDate, setReminderDate] = useState(() => {
    if (existingReminder?.reminderDate) return existingReminder.reminderDate
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    return localDateString(tomorrow)
  })
  const [stockLevel, setStockLevel] = useState(existingReminder?.stockLevel ?? Math.min(
    Number(item.quantity),
    Math.max(0, Math.ceil(Number(item.quantity) / 2)),
  ))
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"

    function handleKeyDown(event) {
      if (event.key === "Escape") onClose()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [onClose])

  async function submit(event) {
    event.preventDefault()
    const parsedStockLevel = Number(stockLevel)
    const currentStock = Number(item.quantity)

    if (!isValidDateString(reminderDate)) {
      setError("Choose a valid reminder date.")
      return
    }
    if (reminderDate < localDateString(new Date())) {
      setError("The reminder date cannot be in the past.")
      return
    }
    if (!Number.isFinite(currentStock) || currentStock < 0) {
      setError("Current inventory stock is invalid, so a reminder cannot be set.")
      return
    }
    if (!Number.isFinite(parsedStockLevel) || parsedStockLevel < 0 || parsedStockLevel > currentStock) {
      setError(`Enter a stock level from zero up to ${currentStock} ${item.unit}.`)
      return
    }

    setSaving(true)
    setError("")
    try {
      const { data } = await saveInventoryReminder(item.id, {
        reminderDate,
        stockLevel: parsedStockLevel,
      })
      onSaved?.(data.data)
      onClose()
    } catch (saveError) {
      setError(saveError.response?.data?.message || "Could not save the reminder. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="inventory-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="inventory-dialog inventory-reminder-dialog" role="dialog" aria-modal="true" aria-labelledby="inventory-reminder-title">
        <header className="inventory-dialog-header">
          <div className="inventory-reminder-heading-icon"><BellRing size={18} aria-hidden="true" /></div>
          <div>
            <h2 id="inventory-reminder-title">Set a stock reminder</h2>
            <p>Get a reminder for {item.name} by day or when its stock reaches a level.</p>
          </div>
          <button type="button" className="inventory-dialog-close" onClick={onClose} aria-label="Close reminder">
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <form className="inventory-dialog-form" onSubmit={submit}>
          <label>
            Reminder day
            <span className="inventory-reminder-field-icon">
              <CalendarDays size={15} aria-hidden="true" />
              <input
                type="date"
                min={localDateString(new Date())}
                value={reminderDate}
                onChange={(event) => setReminderDate(event.target.value)}
                required
              />
            </span>
          </label>
          <label>
            Remind me when stock is at or below
            <span className="inventory-reminder-stock-field">
              <input
                type="number"
                min="0"
                max={item.quantity}
                step="0.01"
                value={stockLevel}
                onChange={(event) => setStockLevel(event.target.value)}
                required
              />
              <strong>{item.unit}</strong>
            </span>
          </label>
          <p className="inventory-reminder-current-stock">Current stock: <strong>{item.quantity} {item.unit}</strong></p>
          <p className="inventory-reminder-preview-note">You’ll receive a notification when either condition is met.</p>
          {error && <p className="inventory-dialog-error" role="alert">{error}</p>}
          <footer>
            <button type="button" className="inventory-button-secondary" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="inventory-button-primary" disabled={saving}>{saving ? "Saving..." : existingReminder ? "Update reminder" : "Save reminder"}</button>
          </footer>
        </form>
      </section>
    </div>
  )
}

export default ReminderModal
