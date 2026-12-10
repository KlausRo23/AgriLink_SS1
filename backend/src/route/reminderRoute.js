import express from "express"
import { verifyAccessToken } from "../middleware/auth.js"
import isFarmer from "../middleware/isFarmer.js"
import {
    getReminder,
    saveReminder,
    deleteReminder
} from "../controller/reminderController.js"

const router = express.Router()

router.get("/:inventoryId", verifyAccessToken, isFarmer, getReminder)
router.put("/:inventoryId", verifyAccessToken, isFarmer, saveReminder)
router.delete("/:inventoryId", verifyAccessToken, isFarmer, deleteReminder)

export default router
