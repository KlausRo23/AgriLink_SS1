import * as reminderService from "../service/reminderService.js"

function handleError(res, error) {
    if (error.statusCode) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
            data: error.errors ?? null
        })
    }
    if (error.name === "ValidationError" || error.name === "CastError") {
        return res.status(400).json({ success: false, message: "Validation failed", data: null })
    }
    console.error("Reminder controller error:", error)
    return res.status(500).json({ success: false, message: "Could not process reminder", data: null })
}

export async function getReminder(req, res) {
    try {
        const reminder = await reminderService.getReminder(req.params.inventoryId, req.user)
        return res.status(200).json({ success: true, message: "Reminder fetched", data: reminder })
    } catch (error) {
        return handleError(res, error)
    }
}

export async function saveReminder(req, res) {
    try {
        const reminder = await reminderService.saveReminder(req.params.inventoryId, req.body, req.user)
        return res.status(200).json({ success: true, message: "Reminder saved", data: reminder })
    } catch (error) {
        return handleError(res, error)
    }
}

export async function deleteReminder(req, res) {
    try {
        await reminderService.deleteReminder(req.params.inventoryId, req.user)
        return res.status(200).json({ success: true, message: "Reminder deleted", data: null })
    } catch (error) {
        return handleError(res, error)
    }
}
