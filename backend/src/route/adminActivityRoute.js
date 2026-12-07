import express from "express"
import History from "../model/History.js"
import Listing from "../model/Listing.js"
import { verifyAccessToken } from "../middleware/auth.js"
import authorize from "../middleware/verifyRoles.js"
import { ADMIN_ROLES } from "../constant/roles.js"

const router = express.Router()

const parseDate = (value) => {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
}

router.get("/", verifyAccessToken, authorize(...ADMIN_ROLES), async (req, res) => {
    try {
        const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 200, 1), 500)
        const range = {}
        const from = req.query.from && parseDate(req.query.from)
        const to = req.query.to && parseDate(req.query.to)
        if (from) range.$gte = from
        if (to) range.$lte = to
        const hasRange = Object.keys(range).length > 0

        const [history, reviewed] = await Promise.all([
            History.find(hasRange ? { createdAt: range } : {}).sort({ createdAt: -1 }).limit(limit).lean(),
            Listing.find({ reviewedAt: hasRange ? range : { $ne: null } }).sort({ reviewedAt: -1 }).limit(limit).lean()
        ])

        return res.status(200).json({
            success: true,
            message: "Activity fetched",
            data: {
                history: history.map((entry) => {
                    const state = entry.newState || entry.previousState || {}
                    return {
                        id: String(entry._id),
                        owner: entry.owner,
                        itemType: entry.itemType,
                        action: entry.action,
                        name: state.name || "Farm item",
                        price: state.price ?? null,
                        quantity: state.quantity ?? state.stock ?? state.seedlings ?? null,
                        unit: state.unit || "",
                        status: state.status || "",
                        createdAt: entry.createdAt
                    }
                }),
                reviews: reviewed.map((listing) => ({
                    id: String(listing._id),
                    owner: listing.owner,
                    reviewedBy: listing.reviewedBy,
                    name: listing.name,
                    price: listing.price,
                    status: listing.status,
                    note: listing.reviewNote,
                    createdAt: listing.reviewedAt
                }))
            }
        })
    } catch (error) {
        console.error("Admin activity error:", error)
        return res.status(500).json({ success: false, message: "Could not load activity", data: null })
    }
})

export default router