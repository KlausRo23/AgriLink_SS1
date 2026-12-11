import assert from "node:assert/strict"
import { test } from "node:test"
import Crop from "../src/model/Crop.js"
import Farmer from "../src/model/Farmer.js"
import Farm from "../src/model/Farm.js"
import InboxConversation from "../src/model/InboxConversation.js"
import Inventory from "../src/model/Inventory.js"
import Listing from "../src/model/Listing.js"
import { getDashboard } from "../src/controller/dashboardController.js"

function queryResult(value) {
    return {
        select() { return this },
        sort() { return this },
        limit() { return this },
        async lean() { return value }
    }
}

test("dashboard returns the authenticated farmer's farm and profile photo URL", async (t) => {
    const originalPublicBaseUrl = process.env.PUBLIC_BASE_URL
    const originals = {
        farmerFindOne: Farmer.findOne,
        farmFindOne: Farm.findOne,
        cropCountDocuments: Crop.countDocuments,
        cropFind: Crop.find,
        inventoryAggregate: Inventory.aggregate,
        inventoryFind: Inventory.find,
        listingAggregate: Listing.aggregate,
        listingFind: Listing.find,
        conversationAggregate: InboxConversation.aggregate,
    }
    const owner = "ss1-farmer-id"
    const farmer = {
        _id: "farmer-profile-id",
        firstName: "Roven",
        lastName: "Farmer",
        profile: "/uploads/farmers/profile.webp",
        region: "ncr",
    }
    const farm = {
        farmName: "Correct Farm",
        location: "NCR",
        description: "Farmer's own farm",
        specialty: ["Tomato"],
        deliveryMode: ["deliver"],
        deliverableRegions: ["ncr"],
        farmPhoto: null,
    }
    let farmerQuery
    let farmQuery

    process.env.PUBLIC_BASE_URL = "https://ss2.example.test"
    Farmer.findOne = (query) => {
        farmerQuery = query
        return queryResult(farmer)
    }
    Farm.findOne = (query) => {
        farmQuery = query
        return queryResult(farm)
    }
    Crop.countDocuments = async () => 0
    Crop.find = () => queryResult([])
    Inventory.aggregate = async () => []
    Inventory.find = () => queryResult([])
    Listing.aggregate = async () => []
    Listing.find = () => queryResult([])
    InboxConversation.aggregate = async () => []

    t.after(() => {
        if (originalPublicBaseUrl === undefined) delete process.env.PUBLIC_BASE_URL
        else process.env.PUBLIC_BASE_URL = originalPublicBaseUrl
        Farmer.findOne = originals.farmerFindOne
        Farm.findOne = originals.farmFindOne
        Crop.countDocuments = originals.cropCountDocuments
        Crop.find = originals.cropFind
        Inventory.aggregate = originals.inventoryAggregate
        Inventory.find = originals.inventoryFind
        Listing.aggregate = originals.listingAggregate
        Listing.find = originals.listingFind
        InboxConversation.aggregate = originals.conversationAggregate
    })

    let responseBody
    const response = {
        statusCode: null,
        status(code) {
            this.statusCode = code
            return this
        },
        json(body) {
            responseBody = body
            return this
        }
    }

    await getDashboard({ user: { id: owner } }, response)

    assert.deepEqual(farmerQuery, { ssoUserId: owner })
    assert.deepEqual(farmQuery, { owner: farmer._id })
    assert.equal(response.statusCode, 200)
    assert.equal(responseBody.data.profile.account.profileUrl, "https://ss2.example.test/uploads/farmers/profile.webp")
    assert.equal(responseBody.data.profile.farm.farmName, "Correct Farm")
    assert.equal(responseBody.data.profile.farm.location, "NCR")
})
