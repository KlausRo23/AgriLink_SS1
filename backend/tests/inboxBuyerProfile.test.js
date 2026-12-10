import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import InboxConversation from "../src/model/InboxConversation.js"
import { getBuyerProfileForConversation } from "../src/service/inboxService.js"

const originalFindOne = InboxConversation.findOne
const originalFetch = globalThis.fetch
const originalSs3ApiUrl = process.env.SS3_API_URL
const originalInternalApiKey = process.env.INTERNAL_API_KEY

afterEach(() => {
    InboxConversation.findOne = originalFindOne
    globalThis.fetch = originalFetch
    if (originalSs3ApiUrl === undefined) delete process.env.SS3_API_URL
    else process.env.SS3_API_URL = originalSs3ApiUrl
    if (originalInternalApiKey === undefined) delete process.env.INTERNAL_API_KEY
    else process.env.INTERNAL_API_KEY = originalInternalApiKey
})

test("fetches the buyer through SS3's internal inbox route", async () => {
    const conversationId = "507f1f77bcf86cd799439011"
    const farmerId = "507f1f77bcf86cd799439012"
    const buyerId = "507f1f77bcf86cd799439013"
    const buyer = { id: buyerId, name: "Buyer Name" }
    let request

    InboxConversation.findOne = async () => ({
        farmerId,
        buyerId,
    })
    process.env.SS3_API_URL = "https://ss3.example.com/api"
    process.env.INTERNAL_API_KEY = "test-internal-key"
    globalThis.fetch = async (url, options) => {
        request = { url: String(url), options }
        return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, buyer }),
        }
    }

    const result = await getBuyerProfileForConversation(conversationId, {
        id: farmerId,
        role: "farmer",
    })

    assert.deepEqual(result, buyer)
    assert.equal(
        request.url,
        `https://ss3.example.com/api/buyers/internal/inbox/${buyerId}?farmerId=${farmerId}`
    )
    assert.equal(request.options.headers["x-internal-key"], "test-internal-key")
})

test("does not fetch buyer details for a farmer who does not own the conversation", async () => {
    InboxConversation.findOne = async () => ({
        farmerId: "507f1f77bcf86cd799439014",
        buyerId: "507f1f77bcf86cd799439012",
    })
    let fetchCalled = false
    globalThis.fetch = async () => {
        fetchCalled = true
        throw new Error("Fetch must not be called")
    }

    await assert.rejects(
        getBuyerProfileForConversation("507f1f77bcf86cd799439011", {
            id: "507f1f77bcf86cd799439012",
            role: "farmer",
        }),
        { statusCode: 403 }
    )
    assert.equal(fetchCalled, false)
})

test("maps SS3 internal authorization failures to a gateway error, not a login failure", async () => {
    InboxConversation.findOne = async () => ({
        farmerId: "507f1f77bcf86cd799439012",
        buyerId: "507f1f77bcf86cd799439013",
    })
    process.env.SS3_API_URL = "https://ss3.example.com/api"
    process.env.INTERNAL_API_KEY = "test-internal-key"
    globalThis.fetch = async () => ({
        ok: false,
        status: 401,
        json: async () => ({ success: false, message: "Not authorized" }),
    })

    await assert.rejects(
        getBuyerProfileForConversation("507f1f77bcf86cd799439011", {
            id: "507f1f77bcf86cd799439012",
            role: "farmer",
        }),
        {
            message: "SS3 rejected the internal buyer request; check that INTERNAL_API_KEY matches on both services",
            statusCode: 502,
        }
    )
})
