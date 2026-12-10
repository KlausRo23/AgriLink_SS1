import express from "express"
import mongoose from "mongoose"
import { verifyInternalKey } from "../middleware/internalAuth.js"
import { receiveSystemNotification } from "../controller/notificationController.js"
import Listing from "../model/Listing.js"
import Archive from "../model/Archive.js"

const router = express.Router()

router.post("/notifications", verifyInternalKey, receiveSystemNotification)

// SS1 uses this to find the farmer being reported
router.get("/listings/:id/owner", verifyInternalKey, async (req, res) => {
    try {
        const { id } = req.params
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ success: false, message: "Invalid id", data: null })
        }
        // Check the archive too, in case the farmer deleted the listing
        const record =
            (await Listing.findById(id).select("owner").lean()) ||
            (await Archive.findOne({ itemType: "Listing", originalId: id }).select("owner").lean())
        if (!record) {
            return res.status(404).json({ success: false, message: "Listing not found", data: null })
        }
        return res.json({ success: true, data: { ssoUserId: record.owner } })
    } catch (err) {
        console.error("Listing owner lookup failed:", err.message)
        return res.status(500).json({ success: false, message: "Internal server error", data: null })
    }
})

export default router
