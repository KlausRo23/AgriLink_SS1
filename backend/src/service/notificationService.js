import mongoose from "mongoose"
import Notification from "../model/Notification.js"
import AppError from "../utils/AppError.js"

const presentNotification = (notification) => ({
    id: String(notification._id),
    type: notification.type,
    title: notification.title,
    message: notification.message,
    referenceId: String(notification.referenceId),
    isRead: notification.isRead,
    createdAt: notification.createdAt
})

export async function listNotifications(requester) {
    const filter = { recipient: requester.id }
    const [notifications, unreadCount] = await Promise.all([
        Notification.find(filter).sort({ createdAt: -1 }).limit(30).lean(),
        Notification.countDocuments({ ...filter, isRead: false })
    ])

    return {
        notifications: notifications.map(presentNotification),
        unreadCount
    }
}

export async function markNotificationRead(id, requester) {
    if (!mongoose.isValidObjectId(id)) throw new AppError("Invalid notification id", 400)
    const notification = await Notification.findOneAndUpdate(
        { _id: id, recipient: requester.id },
        { $set: { isRead: true } },
        { new: true }
    ).lean()
    if (!notification) throw new AppError("Notification not found", 404)
    return presentNotification(notification)
}

export async function markAllNotificationsRead(requester) {
    const result = await Notification.updateMany(
        { recipient: requester.id, isRead: false },
        { $set: { isRead: true } }
    )
    return { modifiedCount: result.modifiedCount }
}

export async function createSystemNotification(payload = {}) {
    const { recipientId, eventKey, type, referenceModel, referenceId, title, message } = payload
    const required = [recipientId, eventKey, type, referenceModel, title, message]

    if (required.some((value) => typeof value !== "string" || !value.trim()) || !mongoose.isValidObjectId(referenceId)) {
        throw new AppError("Invalid notification payload", 400)
    }

    await Notification.updateOne(
        { recipient: recipientId, eventKey },
        { $setOnInsert: { type, referenceModel, referenceId, title, message } },
        { upsert: true, runValidators: true }
    )
}
