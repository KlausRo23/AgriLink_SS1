import mongoose from "mongoose"
import Inventory from "../model/Inventory.js"
import Notification from "../model/Notification.js"
import Reminder from "../model/Reminder.js"
import AppError from "../utils/AppError.js"

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const SCHEDULER_INTERVAL_MS = 60_000

function parseReminderDate(value) {
    if (typeof value !== "string" || !DATE_PATTERN.test(value)) return null
    const [year, month, day] = value.split("-").map(Number)
    if (year < 2000 || year > 2100) return null
    const date = new Date(Date.UTC(year, month - 1, day))
    return date.toISOString().slice(0, 10) === value ? date : null
}

function presentReminder(reminder) {
    return {
        id: String(reminder._id),
        inventoryId: String(reminder.inventory),
        reminderDate: reminder.reminderDate.toISOString().slice(0, 10),
        stockLevel: reminder.stockLevel,
        unit: reminder.unit,
        isActive: reminder.isActive,
        triggeredAt: reminder.triggeredAt,
        triggeredBy: reminder.triggeredBy
    }
}

async function findOwnedInventory(inventoryId, requester) {
    if (!mongoose.isValidObjectId(inventoryId)) throw new AppError("Invalid inventory id", 400)
    const inventory = await Inventory.findOne({ _id: inventoryId, owner: requester.id })
        .select("_id owner name quantity unit")
        .lean()
    if (!inventory) throw new AppError("Inventory item not found", 404)
    return inventory
}

async function notifyAndDeactivate(reminder, inventory, trigger) {
    const triggerLabel = trigger === "date" ? "The reminder date has arrived" : "Your stock reached its reminder level"
    const eventKey = `inventory-reminder:${reminder._id}:${reminder.updatedAt.getTime()}`
    await Notification.updateOne(
        { recipient: reminder.owner, eventKey },
        {
            $setOnInsert: {
                recipient: reminder.owner,
                type: "REMINDER",
                referenceModel: "Inventory",
                referenceId: inventory._id,
                eventKey,
                title: `${inventory.name} reminder`,
                message: `${triggerLabel}. Current stock: ${inventory.quantity} ${inventory.unit}.`
            }
        },
        { upsert: true, runValidators: true }
    )
    await Reminder.updateOne(
        { _id: reminder._id, isActive: true },
        { $set: { isActive: false, triggeredAt: new Date(), triggeredBy: trigger } }
    )
}

async function evaluateReminder(reminder, inventory, now = new Date()) {
    if (!reminder.isActive) return false
    const stockReached = inventory.quantity <= reminder.stockLevel
    const dateReached = reminder.reminderDate <= now
    if (!stockReached && !dateReached) return false

    await notifyAndDeactivate(reminder, inventory, stockReached ? "stock" : "date")
    return true
}

export async function getReminder(inventoryId, requester) {
    const inventory = await findOwnedInventory(inventoryId, requester)
    const reminder = await Reminder.findOne({
        inventory: inventory._id,
        owner: requester.id,
        isActive: true
    }).lean()
    return reminder ? presentReminder(reminder) : null
}

export async function saveReminder(inventoryId, body, requester) {
    const inventory = await findOwnedInventory(inventoryId, requester)
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new AppError("Invalid reminder details", 400)
    }
    const reminderDate = parseReminderDate(body.reminderDate)
    const stockLevel = typeof body.stockLevel === "number" ? body.stockLevel : Number(body.stockLevel)

    if (!reminderDate) {
        throw new AppError("Choose a valid reminder date", 400, { reminderDate: "must use YYYY-MM-DD" })
    }
    const today = new Date()
    today.setUTCHours(0, 0, 0, 0)
    if (reminderDate < today) {
        throw new AppError("The reminder date cannot be in the past", 400, { reminderDate: "cannot be in the past" })
    }
    if (
        !Number.isFinite(stockLevel)
        || stockLevel < 0
        || stockLevel > inventory.quantity
        || Math.round(stockLevel * 100) / 100 !== stockLevel
    ) {
        throw new AppError("Choose a stock level from zero up to current stock", 400, {
            stockLevel: `must be between 0 and ${inventory.quantity} with at most 2 decimal places`
        })
    }

    const reminder = await Reminder.findOneAndUpdate(
        { inventory: inventory._id, owner: requester.id },
        {
            $set: {
                reminderDate,
                stockLevel,
                unit: inventory.unit,
                isActive: true,
                triggeredAt: null,
                triggeredBy: null
            }
        },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean()

    await evaluateReminder(reminder, inventory)
    const savedReminder = await Reminder.findById(reminder._id).lean()
    return presentReminder(savedReminder)
}

export async function deleteReminder(inventoryId, requester) {
    const inventory = await findOwnedInventory(inventoryId, requester)
    await Reminder.deleteOne({ inventory: inventory._id, owner: requester.id })
}

export async function checkInventoryReminders(inventoryId) {
    if (!mongoose.isValidObjectId(inventoryId)) return
    const inventory = await Inventory.findById(inventoryId)
        .select("_id owner name quantity unit")
        .lean()
    if (!inventory) return

    const reminders = await Reminder.find({
        inventory: inventory._id,
        owner: inventory.owner,
        isActive: true
    }).lean()
    for (const reminder of reminders) {
        await evaluateReminder(reminder, inventory)
    }
}

export async function processDueReminders() {
    const now = new Date()
    const reminders = await Reminder.find({ isActive: true }).lean()
    for (const reminder of reminders) {
        try {
            const inventory = await Inventory.findOne({ _id: reminder.inventory, owner: reminder.owner })
                .select("_id owner name quantity unit")
                .lean()
            if (inventory) await evaluateReminder(reminder, inventory, now)
            else await Reminder.updateOne({ _id: reminder._id, isActive: true }, { $set: { isActive: false } })
        } catch (error) {
            console.error(`Could not process reminder ${reminder._id}:`, error)
        }
    }
}

export function startReminderScheduler() {
    const run = () => {
        processDueReminders().catch((error) => console.error("Reminder scheduler failed:", error))
    }
    run()
    const timer = setInterval(run, SCHEDULER_INTERVAL_MS)
    timer.unref?.()
}
