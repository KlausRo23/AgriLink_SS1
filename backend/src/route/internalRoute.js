import express from "express"
import { verifyInternalKey } from "../middleware/internalAuth.js"
import { receiveSystemNotification } from "../controller/notificationController.js"

const router = express.Router()

router.post("/notifications", verifyInternalKey, receiveSystemNotification)

export default router
