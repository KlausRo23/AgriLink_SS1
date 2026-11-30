import express from "express"
import { verifyAccessToken } from "../middleware/auth.js"
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from "../controller/notificationController.js"

const router = express.Router()

router.use(verifyAccessToken)
router.get("/", getNotifications)
router.patch("/read-all", markAllNotificationsRead)
router.patch("/:id/read", markNotificationRead)

export default router