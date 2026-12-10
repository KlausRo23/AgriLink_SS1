import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import Farmer from "../src/model/Farmer.js"
import Farm from "../src/model/Farm.js"
import InboxConversation from "../src/model/InboxConversation.js"
import Inventory from "../src/model/Inventory.js"
import Listing from "../src/model/Listing.js"
import Notification from "../src/model/Notification.js"
import {
    createOrderRequest,
    getBuyerProfileForConversation,
    presentConversation
} from "../src/service/inboxService.js"

const originalFindOne = InboxConversation.findOne
const originalConversationCreate = InboxConversation.create
const originalConversationUpdateOne = InboxConversation.updateOne
const originalListingFindOne = Listing.findOne
const originalInventoryFindOne = Inventory.findOne
const originalFarmerFindOne = Farmer.findOne
const originalFarmFindOne = Farm.findOne
const originalNotificationUpdateOne = Notification.updateOne
const originalFetch = globalThis.fetch
const originalConsoleWarn = console.warn
const originalSs3ApiUrl = process.env.SS3_API_URL
const originalSs3InternalApiKey = process.env.SS3_INTERNAL_API_KEY

afterEach(() => {
    InboxConversation.findOne = originalFindOne
    InboxConversation.create = originalConversationCreate
    InboxConversation.updateOne = originalConversationUpdateOne
    Listing.findOne = originalListingFindOne
    Inventory.findOne = originalInventoryFindOne
    Farmer.findOne = originalFarmerFindOne
    Farm.findOne = originalFarmFindOne
    Notification.updateOne = originalNotificationUpdateOne
    globalThis.fetch = originalFetch
    console.warn = originalConsoleWarn
    if (originalSs3ApiUrl === undefined) delete process.env.SS3_API_URL
    else process.env.SS3_API_URL = originalSs3ApiUrl
    if (originalSs3InternalApiKey === undefined) delete process.env.SS3_INTERNAL_API_KEY
    else process.env.SS3_INTERNAL_API_KEY = originalSs3InternalApiKey
})

test("fetches the buyer and backfills a placeholder conversation name", async () => {
    const conversationId = "507f1f77bcf86cd799439011"
    const farmerId = "507f1f77bcf86cd799439012"
    const buyerId = "507f1f77bcf86cd799439013"
    const buyer = { id: buyerId, name: "Buyer Name" }
    let request
    let updateFilter

    InboxConversation.findOne = async () => ({
        _id: conversationId,
        farmerId,
        buyerId,
        buyerName: "Buyer",
    })
    InboxConversation.updateOne = async (filter) => {
        updateFilter = filter
        return { modifiedCount: 1 }
    }
    process.env.SS3_API_URL = "https://ss3.example.com/api"
    process.env.SS3_INTERNAL_API_KEY = "unit-test-key"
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
    assert.equal(request.options.headers["x-internal-key"], "unit-test-key")
    assert.equal(updateFilter._id, conversationId)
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

function installOrderRequestMocks(onCreate) {
    const listing = {
        _id: "507f1f77bcf86cd799439021",
        owner: "507f1f77bcf86cd799439022",
        inventory: "507f1f77bcf86cd799439023",
        name: "Mango",
        price: 25,
        stock: 20,
        unit: "kg",
    }
    const now = new Date("2026-12-11T00:00:00.000Z")

    Listing.findOne = () => ({ lean: async () => listing })
    Inventory.findOne = () => ({
        lean: async () => ({ _id: listing.inventory, quantity: 20, expirationDate: null }),
    })
    Farmer.findOne = () => ({
        select() { return this },
        lean: async () => ({ _id: "507f1f77bcf86cd799439024", firstName: "Farmer" }),
    })
    Farm.findOne = () => ({
        select() { return this },
        lean: async () => null,
    })
    InboxConversation.create = async (data) => {
        onCreate(data)
        return {
            ...data,
            _id: "507f1f77bcf86cd799439025",
            archivedFor: [],
            messages: [],
            createdAt: now,
            updatedAt: now,
        }
    }
    Notification.updateOne = async () => ({ upsertedCount: 1 })

    return listing
}

test("uses real request fields first and fills a placeholder buyer name from SS3", async () => {
    let createdConversation
    const listing = installOrderRequestMocks((data) => {
        createdConversation = data
    })
    process.env.SS3_API_URL = "https://ss3.example.com/api"
    process.env.SS3_INTERNAL_API_KEY = "unit-test-key"
    let requestedUrl
    globalThis.fetch = async (url) => {
        requestedUrl = String(url)
        return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, buyer: { name: "Maya Santos" } }),
        }
    }

    await createOrderRequest({
        listingId: listing._id,
        quantity: 2,
        buyerName: " Buyer ",
        businessName: "Maya Trading",
        location: "Cebu City",
    }, {
        id: "507f1f77bcf86cd799439026",
        role: "buyer",
    })

    assert.equal(createdConversation.buyerName, "Maya Santos")
    assert.equal(createdConversation.buyerBusinessName, "Maya Trading")
    assert.equal(createdConversation.buyerLocation, "Cebu City")
    assert.equal(
        requestedUrl,
        "https://ss3.example.com/api/buyers/internal/inbox/507f1f77bcf86cd799439026?farmerId=507f1f77bcf86cd799439022"
    )
})

test("keeps order creation working with placeholders if SS3 buyer lookup fails", async () => {
    let createdConversation
    const listing = installOrderRequestMocks((data) => {
        createdConversation = data
    })
    process.env.SS3_API_URL = "https://ss3.example.com/api"
    process.env.SS3_INTERNAL_API_KEY = "unit-test-key"
    globalThis.fetch = async () => {
        throw new Error("SS3 unavailable")
    }
    console.warn = () => {}

    const result = await createOrderRequest({
        listingId: listing._id,
        quantity: 2,
    }, {
        id: "507f1f77bcf86cd799439026",
        role: "buyer",
    })

    assert.equal(createdConversation.buyerName, "Buyer")
    assert.equal(createdConversation.buyerBusinessName, "")
    assert.equal(createdConversation.buyerLocation, "")
    assert.equal(result.buyer.fullName, "Buyer")
    assert.equal(result.buyer.businessName, "Buyer business name not provided")
    assert.equal(result.buyer.location, "Buyer location not provided")
})

test("mapper uses safe buyer defaults when stored buyer fields are missing", () => {
    const conversation = {
        _id: "507f1f77bcf86cd799439025",
        farmerId: "farmer-id",
        buyerId: "buyer-id",
        buyerName: "Buyer",
        buyerBusinessName: "",
        buyerLocation: "",
    }

    const result = presentConversation(conversation, { id: "farmer-id", role: "farmer" })

    assert.equal(result.customerName, "Buyer")
    assert.equal(result.buyer.fullName, "Buyer")
    assert.equal(result.buyer.businessName, "Buyer business name not provided")
    assert.equal(result.buyer.location, "Buyer location not provided")
})

test("maps SS3 internal authorization failures to a gateway error, not a login failure", async () => {
    InboxConversation.findOne = async () => ({
        farmerId: "507f1f77bcf86cd799439012",
        buyerId: "507f1f77bcf86cd799439013",
    })
    process.env.SS3_API_URL = "https://ss3.example.com/api"
    process.env.SS3_INTERNAL_API_KEY = "unit-test-key"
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
            message: "SS3 rejected the internal buyer request; check that SS3_INTERNAL_API_KEY on SS2 matches INTERNAL_API_KEY on SS3",
            statusCode: 502,
        }
    )
})
