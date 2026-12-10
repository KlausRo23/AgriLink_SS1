import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test } from "node:test"
import jwt from "jsonwebtoken"
import { verifyAccessToken } from "../src/middleware/auth.js"
import authorize from "../src/middleware/verifyRoles.js"
import { ROLES } from "../src/constant/roles.js"

test("accepts SS1 accountType claims as SS2 authorization roles", () => {
    const originalAccessSecret = process.env.ACCESS_SECRET_TOKEN
    const originalSs1Secret = process.env.SS1_JWT_SECRET
    const testSecret = randomBytes(32).toString("hex")

    try {
        process.env.ACCESS_SECRET_TOKEN = ""
        process.env.SS1_JWT_SECRET = testSecret
        const token = jwt.sign(
            { sub: "ss1-farmer-user-id", accountType: "SUPER_ADMIN" },
            testSecret,
            { algorithm: "HS256" }
        )
        const req = { headers: { authorization: `Bearer ${token}` } }
        let nextCalled = false
        let authorized = false
        const res = {
            status() { return this },
            json() { throw new Error("A valid SS1 token should not be rejected") },
        }

        verifyAccessToken(req, res, () => {
            nextCalled = true
            authorize(ROLES.SUPERADMIN)(req, res, () => { authorized = true })
        })

        assert.equal(nextCalled, true)
        assert.equal(authorized, true)
        assert.deepEqual(req.user, { id: "ss1-farmer-user-id", role: "superadmin" })
    } finally {
        if (originalAccessSecret === undefined) delete process.env.ACCESS_SECRET_TOKEN
        else process.env.ACCESS_SECRET_TOKEN = originalAccessSecret
        if (originalSs1Secret === undefined) delete process.env.SS1_JWT_SECRET
        else process.env.SS1_JWT_SECRET = originalSs1Secret
    }
})
