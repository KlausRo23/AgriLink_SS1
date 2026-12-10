import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import Farmer from "../src/model/Farmer.js"
import Notification from "../src/model/Notification.js"
import Verification from "../src/model/Verification.js"
import { reviewVerification } from "../src/service/verificationService.js"

const VERIFICATION_ID = "507f1f77bcf86cd799439011"
const SSO_USER_ID = "ss1-farmer-user-id"
const originalFarmerFindOne = Farmer.findOne
const originalVerificationFindById = Verification.findById
const originalVerificationFindOneAndUpdate = Verification.findOneAndUpdate
const originalNotificationUpdateOne = Notification.updateOne
const originalConsoleError = console.error

afterEach(() => {
    Farmer.findOne = originalFarmerFindOne
    Verification.findById = originalVerificationFindById
    Verification.findOneAndUpdate = originalVerificationFindOneAndUpdate
    Notification.updateOne = originalNotificationUpdateOne
    console.error = originalConsoleError
})

function installReviewMocks({ notificationError } = {}) {
    const calls = { verificationUpdate: null, notification: null, farmerSaveCount: 0, loggedErrors: [] }
    const verification = {
        _id: VERIFICATION_ID,
        ssoUserId: SSO_USER_ID,
        status: "pending",
        supportingDocuments: "/uploads/verification/document.pdf",
        facePhoto: "/uploads/verification/face.webp",
    }
    const farmer = {
        isVerified: "Pending",
        async save() {
            calls.farmerSaveCount += 1
        },
    }

    Verification.findById = async () => verification
    Verification.findOneAndUpdate = async (filter, update, options) => {
        calls.verificationUpdate = { filter, update, options }
        return {
            ...verification,
            ...update.$set,
            toObject() {
                return {
                    ...verification,
                    ...update.$set,
                }
            },
        }
    }
    Farmer.findOne = async (filter) => {
        assert.deepEqual(filter, { ssoUserId: SSO_USER_ID })
        return farmer
    }
    Notification.updateOne = async (filter, update, options) => {
        calls.notification = { filter, update, options }
        if (notificationError) throw notificationError
        return { upsertedCount: 1 }
    }
    console.error = (...args) => calls.loggedErrors.push(args)

    return { calls, farmer }
}

test("rejects a pending verification with remarks and notifies the SSO user", async () => {
    const { calls, farmer } = installReviewMocks()
    const result = await reviewVerification(
        VERIFICATION_ID,
        "rejected",
        "Please upload a clearer document.",
        { id: "507f1f77bcf86cd799439012", role: "superadmin" }
    )

    assert.equal(calls.verificationUpdate.filter.status, "pending")
    assert.equal(calls.verificationUpdate.update.$set.status, "rejected")
    assert.equal(result.status, "rejected")
    assert.equal(farmer.isVerified, "False")
    assert.equal(calls.farmerSaveCount, 1)
    assert.equal(calls.notification.filter.recipient, SSO_USER_ID)
    assert.equal(calls.notification.update.$setOnInsert.type, "VERIFICATION_UPDATE")
    assert.equal(calls.notification.update.$setOnInsert.referenceModel, "Verification")
    assert.equal(calls.notification.update.$setOnInsert.referenceId, VERIFICATION_ID)
    assert.match(calls.notification.update.$setOnInsert.message, /Please upload a clearer document\./)
})

test("rejects a pending verification without remarks and says no reason was provided", async () => {
    const { calls } = installReviewMocks()
    const result = await reviewVerification(
        VERIFICATION_ID,
        "rejected",
        "",
        { id: "507f1f77bcf86cd799439012", role: "superadmin" }
    )

    assert.equal(result.status, "rejected")
    assert.equal(calls.notification.update.$setOnInsert.message, "Your farmer verification was rejected. No reviewer remarks were provided.")
})

test("approves a pending verification and notifies the SSO user", async () => {
    const { calls, farmer } = installReviewMocks()
    const result = await reviewVerification(
        VERIFICATION_ID,
        "approved",
        "",
        { id: "507f1f77bcf86cd799439012", role: "superadmin" }
    )

    assert.equal(result.status, "approved")
    assert.equal(farmer.isVerified, "Verified")
    assert.equal(calls.notification.filter.recipient, SSO_USER_ID)
    assert.equal(calls.notification.update.$setOnInsert.title, "Farmer verification approved")
    assert.equal(calls.notification.update.$setOnInsert.message, "Your farmer verification has been approved.")
})

test("does not fail or undo a saved verification decision if notification creation fails", async () => {
    const { calls, farmer } = installReviewMocks({ notificationError: new Error("notification store unavailable") })
    const result = await reviewVerification(
        VERIFICATION_ID,
        "rejected",
        "Correct the photo.",
        { id: "507f1f77bcf86cd799439012", role: "superadmin" }
    )

    assert.equal(result.status, "rejected")
    assert.equal(farmer.isVerified, "False")
    assert.equal(calls.farmerSaveCount, 1)
    assert.equal(calls.loggedErrors.length, 1)
})
