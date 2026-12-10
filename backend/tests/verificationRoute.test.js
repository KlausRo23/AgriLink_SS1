import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test } from "node:test"
import express from "express"
import jwt from "jsonwebtoken"
import Farmer from "../src/model/Farmer.js"
import Notification from "../src/model/Notification.js"
import Verification from "../src/model/Verification.js"
import verificationRoute from "../src/route/verificationRoute.js"

test("SS1 superadmin reject endpoint persists the decision and returns its existing response shape", async (t) => {
    const originalAccessSecret = process.env.ACCESS_SECRET_TOKEN
    const originalSs1Secret = process.env.SS1_JWT_SECRET
    const originalFarmerFindOne = Farmer.findOne
    const originalVerificationFindById = Verification.findById
    const originalVerificationFindOneAndUpdate = Verification.findOneAndUpdate
    const originalNotificationUpdateOne = Notification.updateOne
    const testSecret = randomBytes(32).toString("hex")
    const verificationId = "507f1f77bcf86cd799439011"
    const ssoUserId = "ss1-farmer-user-id"
    const saved = { filter: null, update: null, notification: null }

    process.env.ACCESS_SECRET_TOKEN = ""
    process.env.SS1_JWT_SECRET = testSecret
    Verification.findById = async () => ({
        _id: verificationId,
        ssoUserId,
        status: "pending",
    })
    Verification.findOneAndUpdate = async (filter, update) => {
        saved.filter = filter
        saved.update = update
        return {
            _id: verificationId,
            ssoUserId,
            status: update.$set.status,
            remarks: update.$set.remarks,
            toObject() {
                return {
                    _id: verificationId,
                    ssoUserId,
                    status: update.$set.status,
                    remarks: update.$set.remarks,
                }
            },
        }
    }
    Farmer.findOne = async () => ({ isVerified: "Pending", async save() {} })
    Notification.updateOne = async (filter, update) => {
        saved.notification = { filter, update }
        return { upsertedCount: 1 }
    }

    const app = express()
    app.use(express.json())
    app.use("/api/verification", verificationRoute)
    const server = app.listen(0, "127.0.0.1")
    t.after(async () => {
        await new Promise((resolve) => server.close(resolve))
        Farmer.findOne = originalFarmerFindOne
        Verification.findById = originalVerificationFindById
        Verification.findOneAndUpdate = originalVerificationFindOneAndUpdate
        Notification.updateOne = originalNotificationUpdateOne
        if (originalAccessSecret === undefined) delete process.env.ACCESS_SECRET_TOKEN
        else process.env.ACCESS_SECRET_TOKEN = originalAccessSecret
        if (originalSs1Secret === undefined) delete process.env.SS1_JWT_SECRET
        else process.env.SS1_JWT_SECRET = originalSs1Secret
    })
    await new Promise((resolve) => server.once("listening", resolve))

    const token = jwt.sign(
        { sub: "ss1-superadmin-id", accountType: "SUPER_ADMIN" },
        testSecret,
        { algorithm: "HS256" }
    )
    const response = await fetch(
        `http://127.0.0.1:${server.address().port}/api/verification/reject-verification/${verificationId}`,
        {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ remarks: "Upload a clearer document." }),
        }
    )
    const body = await response.json()

    assert.equal(response.status, 200)
    assert.deepEqual(
        { success: body.success, message: body.message, status: body.data.status },
        { success: true, message: "Verification rejected", status: "rejected" }
    )
    assert.equal(saved.filter.status, "pending")
    assert.equal(saved.update.$set.status, "rejected")
    assert.equal(saved.notification.filter.recipient, ssoUserId)
    assert.match(saved.notification.update.$setOnInsert.message, /Upload a clearer document\./)
})
