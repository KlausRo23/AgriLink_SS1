import mongoose from "mongoose"
import InboxConversation from "../model/InboxConversation.js"
import Listing from "../model/Listing.js"
import Inventory from "../model/Inventory.js"
import Farmer from "../model/Farmer.js"
import Farm from "../model/Farm.js"
import Order from "../model/Order.js"
import Notification from "../model/Notification.js"
import { checkInventoryReminders } from "./reminderService.js"
import AppError from "../utils/appError.js"

const ORDER_STATUSES = ["confirmed", "preparing", "ready", "delivered", "completed", "cancelled"]
const FINAL_ORDER_STATUSES = new Set(["completed"])
const BUYER_NAME_FALLBACK = "Buyer"
const BUYER_BUSINESS_FALLBACK = "Buyer business name not provided"
const BUYER_LOCATION_FALLBACK = "Buyer location not provided"
const FARMER_NAME_FALLBACK = "Farmer"
const FARM_NAME_FALLBACK = "Farm name not provided"
const FARM_LOCATION_FALLBACK = "Farm location not provided"
const text = (value, maxLength, field, { required = false } = {}) => {
    if (value === undefined || value === null) {
        if (required) throw new AppError(`${field} is required`, 400)
        return ""
    }
    if (typeof value !== "string" || value.trim().length > maxLength || (required && !value.trim())) {
        throw new AppError(`${field} must be ${required ? "non-empty text" : "text"} no longer than ${maxLength} characters`, 400)
    }
    return value.trim()
}

function cleanText(value, maxLength) {
    return typeof value === "string" ? value.trim().slice(0, maxLength).trim() : ""
}

function normalizeBuyerField(value, maxLength) {
    if (typeof value !== "string") return ""
    const normalized = value.trim().slice(0, maxLength).trim()
    return normalized && normalized.toLowerCase() !== BUYER_NAME_FALLBACK.toLowerCase()
        ? normalized
        : ""
}

function firstBuyerField(values, maxLength) {
    for (const value of values) {
        const normalized = normalizeBuyerField(value, maxLength)
        if (normalized) return normalized
    }
    return ""
}

function buildSs3BuyerRequest(buyerId, farmerId) {
    const apiBase = process.env.SS3_API_URL?.replace(/\/+$/, "")
    const ss3Key = process.env.SS3_INTERNAL_API_KEY
    if (!apiBase || !ss3Key) {
        throw new AppError("SS3 buyer service is not configured", 503)
    }

    const url = new URL(
        `buyers/internal/inbox/${encodeURIComponent(buyerId)}`,
        `${apiBase}/`
    )
    url.searchParams.set("farmerId", farmerId)
    return {
        url,
        headers: { "x-internal-key": ss3Key },
        signal: AbortSignal.timeout(10000)
    }
}

async function fetchBuyerSnapshot(buyerId, farmerId) {
    const request = buildSs3BuyerRequest(buyerId, farmerId)
    const response = await fetch(request.url, {
        headers: request.headers,
        signal: request.signal
    })
    if (!response.ok) {
        throw new Error(`SS3 buyer lookup returned HTTP ${response.status}`)
    }

    const payload = await response.json()
    if (payload?.success !== true || !payload.buyer || typeof payload.buyer !== "object") {
        throw new Error("SS3 returned an invalid buyer snapshot")
    }
    return payload.buyer
}

function assertConversationId(id) {
    if (!mongoose.isValidObjectId(id)) throw new AppError("Invalid conversation id", 400)
}

export async function findParticipantConversation(id, requester) {
    assertConversationId(id)
    const conversation = await InboxConversation.findOne({
        _id: id,
        $or: [{ farmerId: requester.id }, { buyerId: requester.id }]
    })
    if (!conversation) {
        // Diagnostic only: tells the Render logs WHY this is a 404.
        // No tokens, keys, or user ids are logged.
        let exists = false
        try {
            exists = Boolean(await InboxConversation.exists({ _id: id }))
        } catch {
            // ignore: the diagnostic must never change the response
        }
        console.warn(
            `[inbox] 404 for conversation ${id}: ` +
            (exists
                ? "it exists but the requester is not its buyer or farmer (id mismatch between services)"
                : "no conversation with this id exists in SS2") +
            ` (requester role: ${requester.role})`
        )
        throw new AppError("Conversation not found", 404)
    }
    return conversation
}

function displayTime(date) {
    if (!date) return ""
    const parsedDate = new Date(date)
    if (Number.isNaN(parsedDate.getTime())) return ""
    return new Intl.DateTimeFormat("en-PH", { hour: "numeric", minute: "2-digit" }).format(parsedDate)
}

export function presentConversation(conversation, requester) {
    const ownAsFarmer = conversation.farmerId === requester.id
    const buyerName = normalizeBuyerField(conversation?.buyerName, 100) || BUYER_NAME_FALLBACK
    const buyerBusinessName = normalizeBuyerField(conversation?.buyerBusinessName, 100) || BUYER_BUSINESS_FALLBACK
    const buyerLocation = normalizeBuyerField(conversation?.buyerLocation, 200) || BUYER_LOCATION_FALLBACK
    const farmerName = cleanText(conversation?.farmerName, 100) || FARMER_NAME_FALLBACK
    const farmName = cleanText(conversation?.farmName, 100)
    const farmLocation = cleanText(conversation?.farmLocation, 200)
    const archived = Array.isArray(conversation?.archivedFor) && conversation.archivedFor.includes(requester.id)
    const messages = (Array.isArray(conversation?.messages) ? conversation.messages : []).map((message) => ({
        id: String(message?._id ?? ""),
        sender: message?.type === "system" ? "system" : message?.senderId === requester.id ? "farmer" : "customer",
        own: message?.senderId === requester.id,
        type: message?.type,
        text: message?.text,
        time: displayTime(message?.createdAt)
    }))

    return {
        id: String(conversation._id),
        isFarmer: ownAsFarmer,
        customerName: ownAsFarmer
            ? buyerName
            : normalizeBuyerField(conversation?.farmName, 100) || normalizeBuyerField(conversation?.farmerName, 100) || "Farmer",
        buyer: {
            id: conversation.buyerId,
            fullName: buyerName,
            businessName: buyerBusinessName,
            location: buyerLocation,
            customerType: "Customer",
            memberSince: "AgriLink member",
            orderCount: 0,
            avatarUrl: ""
        },
        // Farmer/farm details, so the buyer side (SS3) can show who it is ordering from.
        farmer: {
            id: conversation.farmerId,
            // conversation.farmerId is the listing owner, i.e. the farmer's SS1 account id.
            // SS3's MessagesPage reads farmer.ssoUserId and farmer.name, so expose both.
            ssoUserId: conversation.farmerId,
            name: farmerName,
            fullName: farmerName,
            farmName: farmName || FARM_NAME_FALLBACK,
            location: farmLocation || FARM_LOCATION_FALLBACK
        },
        listingId: String(conversation.listingId),
        listingName: conversation.listingName,
        listingPrice: conversation.listingPrice,
        quantity: conversation.quantity,
        unit: conversation.unit,
        subtotal: conversation.subtotal,
        orderStatus: conversation.orderStatus,
        completedAt: conversation.completedAt,
        buyerConfirmedAt: conversation.buyerConfirmedAt,
        archived,
        orderId: conversation.orderId ? String(conversation.orderId) : null,
        deliveryMethod: conversation.deliveryMethod,
        requestedDeliveryDate: conversation.requestedDeliveryDate,
        requestNote: conversation.requestNote,
        requestedAt: conversation?.createdAt
            ? new Date(conversation.createdAt).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })
            : "",
        status: conversation.status,
        updatedAt: displayTime(conversation.updatedAt),
        messages
    }
}

export async function listConversations(requester) {
    const conversations = await InboxConversation.find({
        $or: [{ farmerId: requester.id }, { buyerId: requester.id }]
    }).sort({ updatedAt: -1 }).limit(100).lean()
    return conversations.map((conversation) => presentConversation(conversation, requester))
}

export async function getConversation(id, requester) {
    const conversation = await findParticipantConversation(id, requester)
    return presentConversation(conversation, requester)
}

export async function getBuyerProfileForConversation(id, requester) {
    const conversation = await findParticipantConversation(id, requester)
    if (requester.role !== "farmer" || conversation.farmerId !== requester.id) {
        throw new AppError("Only the farmer can view this buyer's profile", 403)
    }

    const apiBase = process.env.SS3_API_URL?.replace(/\/+$/, "")
    // Key that SS3 expects from callers. Do NOT reuse INTERNAL_API_KEY: on SS2
    // that is the key SS1 uses to call SS2, which is a different secret.
    const ss3Key = process.env.SS3_INTERNAL_API_KEY
    if (!apiBase || !ss3Key) {
        throw new AppError("SS3 buyer service is not configured", 503)
    }

    const url = new URL(
        `buyers/internal/inbox/${encodeURIComponent(conversation.buyerId)}`,
        `${apiBase}/`
    )
    url.searchParams.set("farmerId", conversation.farmerId)

    let response
    try {
        response = await fetch(url, {
            headers: { "x-internal-key": ss3Key },
            signal: AbortSignal.timeout(10000)
        })
    } catch (error) {
        console.error("SS3 buyer lookup failed:", error)
        throw new AppError("Could not reach the SS3 buyer service", 502)
    }

    let payload
    try {
        payload = await response.json()
    } catch {
        throw new AppError("SS3 returned an invalid buyer response", 502)
    }

    if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
            console.error(`SS3 rejected the internal buyer request with HTTP ${response.status}`)
            throw new AppError(
                "SS3 rejected the internal buyer request; check that SS3_INTERNAL_API_KEY on SS2 matches INTERNAL_API_KEY on SS3",
                502
            )
        }
        throw new AppError(
            "SS3 could not retrieve this buyer",
            response.status >= 500 ? 502 : response.status
        )
    }
    if (payload?.success !== true || !payload.buyer || typeof payload.buyer !== "object") {
        throw new AppError("SS3 returned an invalid buyer response", 502)
    }

    // Backfill: older conversations were saved with the placeholder "Buyer".
    // Now that SS3 gave us a real name, store it (without bumping updatedAt,
    // so the conversation list order does not change).
    const realName = normalizeBuyerField(payload.buyer.name, 100)
    if (realName && !normalizeBuyerField(conversation.buyerName, 100)) {
        try {
            await InboxConversation.updateOne(
                { _id: conversation._id },
                { $set: { buyerName: realName } },
                { timestamps: false }
            )
        } catch (error) {
            console.warn("[inbox] could not refresh the stored buyer name:", error.message)
        }
    }

    return payload.buyer
}

export async function createOrderRequest(body = {}, requester) {
    if (!body || typeof body !== "object" || Array.isArray(body)) body = {}
    if (!mongoose.isValidObjectId(body.listingId)) throw new AppError("Invalid listing id", 400)
    const quantity = Number(body.quantity)
    if (!Number.isFinite(quantity) || quantity <= 0 || Math.round(quantity * 100) / 100 !== quantity) {
        throw new AppError("Quantity must be greater than zero with at most 2 decimal places", 400)
    }

    const listing = await Listing.findOne({ _id: body.listingId, status: "approved" }).lean()
    if (!listing) throw new AppError("Listing is not available", 404)
    if (listing.owner === requester.id) throw new AppError("You cannot order your own listing", 403)

    const inventory = await Inventory.findOne({ _id: listing.inventory, owner: listing.owner }).lean()
    if (!inventory || inventory.expirationDate && inventory.expirationDate < new Date()) {
        throw new AppError("This listing is no longer available", 409)
    }
    if (quantity > listing.stock || quantity > inventory.quantity) {
        throw new AppError("Requested quantity exceeds available stock", 400)
    }

    const [farmer] = await Promise.all([
        Farmer.findOne({ ssoUserId: listing.owner }).select("_id firstName lastName suffix").lean()
    ])
    const farm = farmer ? await Farm.findOne({ owner: farmer._id }).select("farmName location").lean() : null

    const requestName = firstBuyerField(
        [body.buyerName, body.name, body.buyer?.name],
        100
    )
    const requestBusinessName = firstBuyerField(
        [body.buyerBusinessName, body.businessName, body.buyer?.businessName],
        100
    )
    const requestLocation = firstBuyerField(
        [body.buyerLocation, body.location, body.buyer?.location],
        200
    )
    let buyerSnapshot = null
    if (!requestName || !requestBusinessName || !requestLocation) {
        try {
            buyerSnapshot = await fetchBuyerSnapshot(requester.id, listing.owner)
        } catch (error) {
            console.warn("[inbox] SS3 buyer snapshot lookup failed; using request values or defaults:", error.message)
        }
    }

    const buyerName = requestName
        || normalizeBuyerField(buyerSnapshot?.name, 100)
        || BUYER_NAME_FALLBACK
    const buyerBusinessName = requestBusinessName
        || normalizeBuyerField(buyerSnapshot?.businessName, 100)
    const buyerLocation = requestLocation
        || normalizeBuyerField(buyerSnapshot?.location, 200)
    const conversation = await InboxConversation.create({
        farmerId: listing.owner,
        buyerId: requester.id,
        listingId: listing._id,
        listingName: listing.name,
        listingPrice: listing.price,
        quantity,
        unit: listing.unit,
        subtotal: Math.round(quantity * listing.price * 100) / 100,
        buyerName,
        buyerBusinessName,
        buyerLocation,
        farmerName: [farmer?.firstName, farmer?.lastName, farmer?.suffix].filter(Boolean).join(" ") || "Farmer",
        farmName: farm?.farmName || "",
        farmLocation: farm?.location || "",
        deliveryMethod: text(body.deliveryMethod, 100, "deliveryMethod") || "To be arranged",
        requestedDeliveryDate: text(body.requestedDeliveryDate, 100, "requestedDeliveryDate") || "To be arranged",
        requestNote: text(body.requestNote, 1000, "requestNote"),
        status: "pending",
        orderStatus: "pending"
    })

    const eventKey = `order-received:${conversation._id}`
    try {
        await Notification.updateOne(
            { recipient: conversation.farmerId, eventKey },
            {
                $setOnInsert: {
                    recipient: conversation.farmerId,
                    type: "ORDER",
                    referenceModel: "InboxConversation",
                    referenceId: conversation._id,
                    eventKey,
                    title: "New order request",
                    message: `${conversation.buyerName} requested ${conversation.quantity} ${conversation.unit} of ${conversation.listingName}.`
                }
            },
            { upsert: true, runValidators: true }
        )
    } catch (error) {
        if (error.code === 11000) {
            const notificationExists = await Notification.exists({
                recipient: conversation.farmerId,
                eventKey
            })
            if (notificationExists) return presentConversation(conversation, requester)
        }
        await Promise.all([
            InboxConversation.deleteOne({ _id: conversation._id }),
            Notification.deleteOne({ recipient: conversation.farmerId, eventKey })
        ])
        throw error
    }

    return presentConversation(conversation, requester)
}

export async function updateRequest(id, action, requester) {
    if (requester.role !== "farmer") throw new AppError("Only the farmer can respond to an order request", 403)
    if (!["accept", "reject"].includes(action)) throw new AppError("Invalid request action", 400)
    const conversation = await findParticipantConversation(id, requester)
    if (conversation.farmerId !== requester.id) throw new AppError("Only the farmer can respond to this request", 403)
    if (conversation.status !== "pending") throw new AppError("This request is no longer pending", 409)

    const now = new Date()
    conversation.status = action === "accept" ? "active" : "declined"
    conversation.orderStatus = action === "accept" ? "confirmed" : "cancelled"
    if (action === "accept") {
        conversation.messages.push({
            senderId: requester.id,
            type: "system",
            text: "Your order has been accepted by farmer.",
            createdAt: now,
            updatedAt: now
        })
    } else {
        conversation.archivedFor.addToSet(requester.id)
    }
    await conversation.save()
    await Order.updateOne(
        { conversation: conversation._id },
        { status: conversation.orderStatus }
    )
    return presentConversation(conversation, requester)
}

async function decreaseOrderStock(conversation) {
    const listing = await Listing.findOne({
        _id: conversation.listingId,
        owner: conversation.farmerId
    }).select("_id inventory stock").lean()
    if (!listing) throw new AppError("The listing for this order is no longer available", 409)

    const inventory = await Inventory.findOne({
        _id: listing.inventory,
        owner: conversation.farmerId
    }).select("_id quantity").lean()
    if (!inventory) throw new AppError("The inventory item for this order is no longer available", 409)

    const quantity = conversation.quantity
    const inventoryUpdate = await Inventory.updateOne(
        { _id: inventory._id, owner: conversation.farmerId, quantity: { $gte: quantity } },
        { $inc: { quantity: -quantity } }
    )
    if (!inventoryUpdate.modifiedCount) {
        throw new AppError("Not enough inventory remains to complete this order", 409)
    }

    try {
        const listingUpdate = await Listing.updateOne(
            { _id: listing._id, owner: conversation.farmerId, stock: { $gte: quantity } },
            { $inc: { stock: -quantity } }
        )
        if (!listingUpdate.modifiedCount) {
            throw new AppError("Not enough listing stock remains to complete this order", 409)
        }
    } catch (error) {
        try {
            const restored = await Inventory.updateOne(
                { _id: inventory._id, owner: conversation.farmerId },
                { $inc: { quantity } }
            )
            if (!restored.modifiedCount) throw new Error("Inventory rollback did not update a record")
        } catch (rollbackError) {
            console.error("Order inventory rollback failed:", rollbackError)
            throw new AppError("Could not complete the order and inventory rollback was incomplete. Please contact support.", 500)
        }
        throw error
    }

    await checkInventoryReminders(inventory._id)
    return { listingId: listing._id, inventoryId: inventory._id, owner: conversation.farmerId, quantity }
}

async function restoreOrderStock(stock) {
    const [inventoryResult, listingResult] = await Promise.all([
        Inventory.updateOne(
            { _id: stock.inventoryId, owner: stock.owner },
            { $inc: { quantity: stock.quantity } }
        ),
        Listing.updateOne(
            { _id: stock.listingId, owner: stock.owner },
            { $inc: { stock: stock.quantity } }
        )
    ])
    if (!inventoryResult.modifiedCount || !listingResult.modifiedCount) {
        throw new Error("Order stock rollback did not update both records")
    }
}

async function ensureOrderNotifications(conversation, orderStatus) {
    const eventKey = `order-${orderStatus}:${conversation._id}`
    const delivered = orderStatus === "delivered"
    const title = delivered ? "Order delivered - confirmation needed" : "Order completed"
    const recipients = [
        {
            recipient: conversation.farmerId,
            message: delivered
                ? conversation.stockDeductedAt
                    ? `The order for ${conversation.quantity} ${conversation.unit} of ${conversation.listingName} is waiting for buyer confirmation. Inventory was adjusted before buyer confirmation was enabled.`
                    : `The order for ${conversation.quantity} ${conversation.unit} of ${conversation.listingName} was delivered. Inventory will be reduced after the buyer confirms receipt.`
                : `The buyer confirmed receipt of ${conversation.quantity} ${conversation.unit} of ${conversation.listingName}. Inventory and listing stock were reduced.`
        },
        {
            recipient: conversation.buyerId,
            message: delivered
                ? `The farmer marked your order for ${conversation.quantity} ${conversation.unit} of ${conversation.listingName} as delivered. Confirm receipt to complete the order.`
                : `You confirmed receipt of ${conversation.quantity} ${conversation.unit} of ${conversation.listingName}. The order is complete.`
        }
    ]
    const uniqueRecipients = [...new Map(recipients.map((item) => [item.recipient, item])).values()]

    try {
        await Notification.bulkWrite(uniqueRecipients.map((notification) => ({
            updateOne: {
                filter: { recipient: notification.recipient, eventKey },
                update: {
                    $setOnInsert: {
                        ...notification,
                        type: "ORDER",
                        referenceModel: "InboxConversation",
                        referenceId: conversation._id,
                        eventKey,
                        title
                    }
                },
                upsert: true
            }
        })))
    } catch (error) {
        if (error.code !== 11000) throw error
        const savedCount = await Notification.countDocuments({
            recipient: { $in: uniqueRecipients.map(({ recipient }) => recipient) },
            eventKey
        })
        if (savedCount !== uniqueRecipients.length) throw error
    }
}

async function changeOrderStatus(id, orderStatus, requester, buyerConfirmation = false) {
    if (buyerConfirmation && requester.role !== "buyer") {
        throw new AppError("Only the buyer can confirm delivery", 403)
    }
    if (!buyerConfirmation && requester.role !== "farmer") {
        throw new AppError("Only the farmer can update order status", 403)
    }
    if (!ORDER_STATUSES.includes(orderStatus)) throw new AppError("Invalid order status", 400)
    const conversation = await findParticipantConversation(id, requester)
    if (buyerConfirmation) {
        if (conversation.buyerId !== requester.id) throw new AppError("Only the buyer can confirm this order", 403)
    } else if (conversation.farmerId !== requester.id) {
        throw new AppError("Only the farmer can update this order", 403)
    }
    if (conversation.status !== "active") throw new AppError("Only active orders can be updated", 409)

    const currentStatus = conversation.orderStatus || "pending"
    if (buyerConfirmation) {
        if (orderStatus !== "completed") throw new AppError("Invalid buyer confirmation action", 400)
        if (FINAL_ORDER_STATUSES.has(currentStatus)) {
            if (conversation.stockDeductedAt) await ensureOrderNotifications(conversation, "completed")
            if (conversation.stockDeductionStartedAt) {
                await InboxConversation.updateOne(
                    { _id: conversation._id, stockDeductedAt: conversation.stockDeductedAt },
                    { $unset: { stockDeductionStartedAt: 1 } }
                )
            }
            return presentConversation(conversation, requester)
        }
        if (currentStatus !== "delivered") {
            throw new AppError("Only delivered orders can be confirmed", 409)
        }
    } else {
        if (FINAL_ORDER_STATUSES.has(currentStatus) || currentStatus === "cancelled") {
            throw new AppError("A completed or cancelled order cannot be changed", 409)
        }
        if (currentStatus === "delivered") {
            if (orderStatus !== "delivered") {
                throw new AppError("This delivered order is waiting for buyer confirmation", 409)
            }
            if (conversation.completedAt || conversation.buyerConfirmedAt) {
                conversation.completedAt = null
                conversation.buyerConfirmedAt = null
                conversation.buyerConfirmedBy = null
                await conversation.save()
            }
            await Order.updateOne(
                { conversation: conversation._id },
                { $set: { status: "delivered", completedAt: null, buyerConfirmedAt: null } }
            )
            await ensureOrderNotifications(conversation, "delivered")
            return presentConversation(conversation, requester)
        }
        if (orderStatus === "completed") {
            throw new AppError("Only the buyer can confirm delivery", 403)
        }
        if (orderStatus === "delivered") {
            conversation.orderStatus = "delivered"
            conversation.completedAt = null
            conversation.buyerConfirmedAt = null
            conversation.buyerConfirmedBy = null
            await conversation.save()
            await Order.updateOne(
                { conversation: conversation._id },
                { $set: { status: "delivered", completedAt: null, buyerConfirmedAt: null } }
            )
            await ensureOrderNotifications(conversation, "delivered")
            return presentConversation(conversation, requester)
        }

        conversation.orderStatus = orderStatus
        conversation.completedAt = null
        await conversation.save()
        await Order.updateOne(
            { conversation: conversation._id },
            { $set: { status: orderStatus } }
        )
        return presentConversation(conversation, requester)
    }

    if (conversation.stockDeductionStartedAt) {
        throw new AppError("This order's completion is already in progress", 409)
    }

    const previousCompletedAt = conversation.completedAt
    const previousBuyerConfirmedAt = conversation.buyerConfirmedAt
    const previousBuyerConfirmedBy = conversation.buyerConfirmedBy
    const stockAlreadyDeducted = Boolean(conversation.stockDeductedAt)
    const startedAt = new Date()
    const claim = await InboxConversation.findOneAndUpdate(
        {
            _id: conversation._id,
            buyerId: requester.id,
            status: "active",
            orderStatus: "delivered",
            stockDeductionStartedAt: null
        },
        { $set: { stockDeductionStartedAt: startedAt } },
        { new: true }
    )
    if (!claim) throw new AppError("This delivery is already being confirmed. Refresh and try again.", 409)

    let stock
    let conversationCommitted = false
    let orderCommitted = false
    const completedAt = new Date()
    const eventKey = `order-completed:${conversation._id}`
    try {
        if (!stockAlreadyDeducted) stock = await decreaseOrderStock(conversation)

        const updatedConversation = await InboxConversation.updateOne(
            {
                _id: conversation._id,
                buyerId: requester.id,
                status: "active",
                orderStatus: "delivered",
                stockDeductionStartedAt: startedAt
            },
            {
                $set: {
                    orderStatus: "completed",
                    completedAt,
                    buyerConfirmedAt: completedAt,
                    buyerConfirmedBy: requester.id,
                    ...(!stockAlreadyDeducted && { stockDeductedAt: completedAt })
                }
            }
        )
        if (!updatedConversation.modifiedCount) {
            throw new AppError("Could not finalize the order status", 409)
        }
        conversationCommitted = true

        if (conversation.orderId) {
            const updatedOrder = await Order.updateOne(
                { _id: conversation.orderId, conversation: conversation._id, status: "delivered" },
                { $set: { status: "completed", completedAt, buyerConfirmedAt: completedAt } }
            )
            if (!updatedOrder.matchedCount) {
                throw new AppError("The order record could not be found", 409)
            }
            orderCommitted = true
        }

        const finalized = await InboxConversation.findById(conversation._id).lean()
        await ensureOrderNotifications(finalized, orderStatus)

        const unlocked = await InboxConversation.updateOne(
            { _id: conversation._id, stockDeductionStartedAt: startedAt },
            { $unset: { stockDeductionStartedAt: 1 } }
        )
        if (!unlocked.modifiedCount) throw new Error("Could not clear the order inventory lock")

        return presentConversation({ ...finalized, stockDeductionStartedAt: null }, requester)
    } catch (error) {
        const rollbackErrors = []
        async function rollback(action) {
            try {
                await action()
            } catch (rollbackError) {
                rollbackErrors.push(rollbackError)
            }
        }

        if (orderCommitted) {
            await rollback(async () => {
                const restoredOrder = await Order.updateOne(
                    { _id: conversation.orderId, conversation: conversation._id, status: orderStatus },
                    { $set: { status: "delivered", completedAt: null, buyerConfirmedAt: null } }
                )
                if (!restoredOrder.matchedCount) throw new Error("Could not restore the order status")
            })
        }
        if (conversationCommitted) {
            await rollback(async () => {
                await InboxConversation.updateOne(
                    {
                        _id: conversation._id,
                        buyerId: requester.id,
                        status: "active",
                        orderStatus: "completed",
                        stockDeductionStartedAt: startedAt,
                        ...(!stockAlreadyDeducted && { stockDeductedAt: completedAt })
                    },
                    {
                        $set: {
                            orderStatus: "delivered",
                            completedAt: previousCompletedAt,
                            buyerConfirmedAt: previousBuyerConfirmedAt,
                            buyerConfirmedBy: previousBuyerConfirmedBy
                        },
                        ...(!stockAlreadyDeducted && { $unset: { stockDeductedAt: 1 } })
                    }
                )
            })
        }
        if (stock) await rollback(() => restoreOrderStock(stock))
        await rollback(async () => {
            await Notification.deleteMany({ referenceId: conversation._id, eventKey })
        })
        await rollback(async () => {
            await InboxConversation.updateOne(
                { _id: conversation._id, stockDeductionStartedAt: startedAt },
                { $unset: { stockDeductionStartedAt: 1 } }
            )
        })
        if (rollbackErrors.length) {
            console.error("Order completion rollback failed:", rollbackErrors)
            throw new AppError("Could not complete the order and rollback was incomplete. Please contact support.", 500)
        }
        throw error
    }
}

export function updateOrderStatus(id, orderStatus, requester) {
    return changeOrderStatus(id, orderStatus, requester)
}

export function confirmOrderDelivery(id, requester) {
    return changeOrderStatus(id, "completed", requester, true)
}

export async function addMessage(id, body, requester) {
    const content = text(body.text, 2000, "text", { required: true })
    const conversation = await findParticipantConversation(id, requester)
    if (conversation.status !== "active") throw new AppError("Messages can only be sent in an active conversation", 409)
    conversation.messages.push({ senderId: requester.id, text: content, type: "message" })
    await conversation.save()
    return presentConversation(conversation, requester)
}

export async function setArchived(id, archived, requester) {
    if (typeof archived !== "boolean") throw new AppError("archived must be true or false", 400)
    const conversation = await findParticipantConversation(id, requester)
    if (archived) conversation.archivedFor.addToSet(requester.id)
    else conversation.archivedFor.pull(requester.id)
    await conversation.save()
    return presentConversation(conversation, requester)
}

export async function listBuyerOrdersForAdmin(buyerId) {
    if (typeof buyerId !== "string" || !buyerId.trim()) {
        throw new AppError("Invalid buyer id", 400)
    }

    const conversations = await InboxConversation.find({ buyerId })
        .sort({ createdAt: -1 })
        .limit(200)
        .select("listingName quantity unit subtotal orderStatus farmerName farmName createdAt completedAt")
        .lean()

    return conversations.map((item) => ({
        _id: String(item._id),
        status: item.orderStatus || "pending",
        seller: { name: item.farmName || item.farmerName },
        items: [{ name: item.listingName, quantity: item.quantity, unit: item.unit }],
        totalAmount: item.subtotal,
        createdAt: item.createdAt,
        completedAt: item.completedAt,
    }))
}