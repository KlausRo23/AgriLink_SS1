import * as notificationService from "../service/notificationService.js"

function handleError(res, error) {
    if (error.statusCode) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
            data: error.errors ?? null
        })
    }
    console.error("Notification controller error:", error)
    return res.status(500).json({ success: false, message: "Could not process notifications", data: null })
}

export async function getNotifications(req, res) {
    try {
        const notifications = await notificationService.listNotifications(req.user)
        return res.status(200).json({ success: true, message: "Notifications fetched", data: notifications })
    } catch (error) {
        return handleError(res, error)
    }
}

export async function markNotificationRead(req, res) {
    try {
        const notification = await notificationService.markNotificationRead(req.params.id, req.user)
        return res.status(200).json({ success: true, message: "Notification marked as read", data: notification })
    } catch (error) {
        return handleError(res, error)
    }
}

export async function markAllNotificationsRead(req, res) {
    try {
        const result = await notificationService.markAllNotificationsRead(req.user)
        return res.status(200).json({ success: true, message: "Notifications marked as read", data: result })
    } catch (error) {
        return handleError(res, error)
    }
}

export async function receiveSystemNotification(req, res) {
    try {
        await notificationService.createSystemNotification(req.body)
        return res.status(201).json({ success: true, message: "Notification saved", data: null })
    } catch (error) {
        return handleError(res, error)
    }
}