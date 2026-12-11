import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Archive, ArrowLeft, Building2, CalendarDays, Check, Inbox, MapPin, MessageCircle,
  MoreVertical, PackageCheck, Search, Send, ShieldCheck, UserRound, X,
} from "lucide-react"
import { useLocation } from "react-router-dom"
import FarmerProfileAvatar from "../component/FarmerProfileAvatar"
import {
  cancelOrder,
  confirmInboxDelivery,
  getInboxBuyerProfile,
  getInboxConversation,
  getInboxConversations,
  respondToInboxRequest,
  sendInboxMessage,
  setInboxArchived,
  updateInboxOrderStatus,
} from "../api/api"
import ConversationCard from "../component/card/ConversationCard"
import MessageCard from "../component/card/MessageCard"
import "../styles/inbox.css"

const money = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 })
const ORDER_STATUSES = [
  { value: "confirmed", label: "Accepted" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready for delivery" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
]

function getInitials(name = "") {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase()
}

function getOrderStatusLabel(status) {
  if (status === "delivered") return "Delivered - awaiting confirmation"
  if (status === "completed") return "Completed"
  return ORDER_STATUSES.find((item) => item.value === status)?.label || "Pending"
}

function getEditableOrderStatus(status) {
  return status === "completed" ? "delivered" : status || "confirmed"
}

function isOrderThread(thread) {
  return Boolean(thread.listingName && Number(thread.quantity) > 0)
}

function matchesInboxFilter(thread, filter) {
  if (filter === "archive") return thread.archived
  if (thread.archived) return false
  if (filter === "requests") return thread.status === "pending"
  if (filter === "active-orders") {
    return thread.status === "active"
      && isOrderThread(thread)
      && !["delivered", "completed", "cancelled"].includes(thread.orderStatus)
  }
  if (filter === "delivered") {
    return thread.status === "active"
      && isOrderThread(thread)
      && ["delivered", "completed"].includes(thread.orderStatus)
  }
  return true
}

function formatBuyerDate(value) {
  if (!value) return "Not available"
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" })
}

function BuyerProfileContent({ buyer, thread, loading, error }) {
  const orderHistory = Array.isArray(buyer?.orderHistory) ? buyer.orderHistory : []
  const name = buyer?.name || thread.buyer?.fullName || thread.customerName

  return (
    <>
      <div className="inbox-buyer-modal-profile">
        <div className="inbox-request-avatar">
          {buyer?.profileImage
            ? <img src={buyer.profileImage} alt="" />
            : <UserRound size={30} aria-hidden="true" />}
        </div>
        <div>
          <h3>{name}</h3>
          <span>{buyer?.businessName || thread.buyer?.businessName || "Customer"}</span>
        </div>
      </div>
      {loading && <p className="inbox-buyer-loading" role="status">Loading buyer details…</p>}
      {error && <p className="inbox-buyer-error" role="alert">{error}</p>}
      <dl className="inbox-buyer-details">
        <div><dt>Email</dt><dd>{buyer?.email || "Not provided"}</dd></div>
        <div><dt>Contact number</dt><dd>{buyer?.mobileNumber || buyer?.contactNumber || "Not provided"}</dd></div>
        <div><dt>Location</dt><dd>{buyer?.location || thread.buyer?.location || "Not provided"}</dd></div>
        <div><dt>AgriLink member since</dt><dd>{formatBuyerDate(buyer?.registeredAt)}</dd></div>
        <div><dt>Orders with you</dt><dd>{buyer ? orderHistory.length : "—"}</dd></div>
      </dl>
      {buyer?.deliveryAddress && (
        <p className="inbox-buyer-private-note">Latest delivery address: {buyer.deliveryAddress}</p>
      )}
      {buyer && (
        <section className="inbox-buyer-order-history" aria-label="Buyer order history">
          <h3>Order history with you</h3>
          {orderHistory.length === 0
            ? <p>No previous orders with this farmer.</p>
            : (
              <ul>
                {orderHistory.map((order) => (
                  <li key={order.id}>
                    <div>
                      <strong>{order.item || order.items?.map((item) => item.name).join(", ") || "Order"}</strong>
                      <span>
                        {order.quantity
                          ? `${order.quantity} ${order.unit || "units"}`
                          : order.items?.map((item) => `${item.quantity} ${item.unit || "units"}`).join(", ")}
                      </span>
                    </div>
                    <div>
                      <span>{getOrderStatusLabel(order.status)}</span>
                      <time dateTime={order.createdAt}>{formatBuyerDate(order.createdAt)}</time>
                    </div>
                    {typeof order.totalAmount === "number" && <b>{money.format(order.totalAmount)}</b>}
                  </li>
                ))}
              </ul>
            )}
        </section>
      )}
    </>
  )
}

function InboxPage() {
  const location = useLocation()
  const [threads, setThreads] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [refreshError, setRefreshError] = useState("")
  const [saving, setSaving] = useState(false)
  const [selectedId, setSelectedId] = useState(() => location.state?.threadId || null)
  const [filter, setFilter] = useState("all")
  const [search, setSearch] = useState("")
  const [draft, setDraft] = useState("")
  const [mobileDetailOpen, setMobileDetailOpen] = useState(Boolean(location.state?.threadId))
  const [buyerDialogOpen, setBuyerDialogOpen] = useState(false)
  const [orderDetailsDialogOpen, setOrderDetailsDialogOpen] = useState(false)
  const [buyerProfile, setBuyerProfile] = useState(null)
  const [buyerProfileThreadId, setBuyerProfileThreadId] = useState(null)
  const [buyerProfileLoading, setBuyerProfileLoading] = useState(false)
  const [buyerProfileError, setBuyerProfileError] = useState("")
  const buyerProfileRequestRef = useRef(0)
  const [pendingOrderStatus, setPendingOrderStatus] = useState(null)
  const [pendingRequestAction, setPendingRequestAction] = useState(null)
  const [notice, setNotice] = useState("")
  const selectedThread = threads.find((thread) => thread.id === selectedId)
  const currentBuyerProfile = buyerProfileThreadId === selectedThread?.id ? buyerProfile : null
  const currentBuyerProfileLoading = buyerProfileThreadId === selectedThread?.id && buyerProfileLoading
  const currentBuyerProfileError = buyerProfileThreadId === selectedThread?.id ? buyerProfileError : ""
  const pendingCount = threads.filter((thread) => thread.status === "pending" && !thread.archived).length
  const activeOrdersCount = threads.filter((thread) => matchesInboxFilter(thread, "active-orders")).length
  const deliveredCount = threads.filter((thread) => matchesInboxFilter(thread, "delivered")).length
  const archivedCount = threads.filter((thread) => thread.archived).length
  const buyerCancelledOrder = selectedThread?.messages.some(
    (message) => message.text === "The buyer cancelled this order."
  ) ?? false

  const loadInbox = useCallback(async () => {
    setLoading(true)
    setLoadError("")
    try {
      const { data } = await getInboxConversations()
      if (!Array.isArray(data?.data)) throw new Error("The inbox response has an invalid format.")
      setThreads(data.data)
      setSelectedId((current) => {
        const preferred = current || location.state?.threadId
        if (preferred && data.data.some((thread) => thread.id === preferred)) return preferred
        return data.data[0]?.id || null
      })
    } catch (error) {
      setLoadError(error.response?.data?.message || error.message || "Could not load your inbox.")
    } finally {
      setLoading(false)
    }
  }, [location.state?.threadId])

  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active) void loadInbox()
    })
    return () => { active = false }
  }, [loadInbox])

  useEffect(() => {
    if (loading || saving || !selectedId) return undefined

    let active = true
    let requestInProgress = false
    async function refreshInbox() {
      if (document.visibilityState !== "visible" || requestInProgress) return
      requestInProgress = true
      try {
        const { data } = await getInboxConversation(selectedId)
        if (data?.data?.id !== selectedId) throw new Error("The inbox response has an invalid format.")
        if (active) {
          setThreads((current) => current.map((thread) => thread.id === selectedId ? data.data : thread))
          setRefreshError("")
        }
      } catch (error) {
        if (active) {
          setRefreshError(error.response?.data?.message || error.message || "Could not refresh your inbox.")
        }
      } finally {
        requestInProgress = false
      }
    }

    const intervalId = window.setInterval(() => {
      void refreshInbox()
    }, 3000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [loading, saving, selectedId])

  useEffect(() => {
    if (!buyerDialogOpen && !orderDetailsDialogOpen && !pendingOrderStatus && !pendingRequestAction) return undefined
    function closeOnEscape(event) {
      if (event.key === "Escape") {
        setBuyerDialogOpen(false)
        setOrderDetailsDialogOpen(false)
        setPendingOrderStatus(null)
        setPendingRequestAction(null)
      }
    }
    window.addEventListener("keydown", closeOnEscape)
    return () => window.removeEventListener("keydown", closeOnEscape)
  }, [buyerDialogOpen, orderDetailsDialogOpen, pendingOrderStatus, pendingRequestAction])

  const visibleThreads = useMemo(() => {
    const query = search.trim().toLowerCase()
    return threads.filter((thread) => {
      if (!matchesInboxFilter(thread, filter)) return false
      return !query || `${thread.customerName} ${thread.listingName} ${thread.messages.at(-1)?.text}`.toLowerCase().includes(query)
    })
  }, [filter, search, threads])

  async function loadBuyerProfile(thread) {
    const requestId = ++buyerProfileRequestRef.current
    setBuyerProfileThreadId(thread.id)
    setBuyerProfile(null)
    setBuyerProfileError("")
    setBuyerProfileLoading(true)
    if (!thread?.id) {
      setBuyerProfileError("This conversation does not include an ID.")
      setBuyerProfileLoading(false)
      return
    }
    try {
      const { data } = await getInboxBuyerProfile(thread.id)
      if (!data?.buyer || typeof data.buyer !== "object") {
        throw new Error("The buyer profile response has an invalid format.")
      }
      if (requestId === buyerProfileRequestRef.current) setBuyerProfile(data.buyer)
    } catch (error) {
      if (requestId === buyerProfileRequestRef.current) {
        setBuyerProfileError(error.response?.data?.message || error.message || "Could not load buyer details.")
      }
    } finally {
      if (requestId === buyerProfileRequestRef.current) setBuyerProfileLoading(false)
    }
  }

  async function mutateThread(request) {
    setSaving(true)
    setNotice("")
    try {
      const { data } = await request()
      const updatedThread = data.data
      setThreads((current) => current.map((thread) => thread.id === updatedThread.id ? updatedThread : thread))
      return updatedThread
    } catch (error) {
      setNotice(error.response?.data?.message || "Could not update this conversation.")
      return null
    } finally {
      setSaving(false)
    }
  }

  function setInboxFilter(nextFilter) {
    setFilter(nextFilter)
    const nextThread = threads.find((thread) => matchesInboxFilter(thread, nextFilter))
    setSelectedId(nextThread?.id || null)
    setMobileDetailOpen(false)
  }

  async function archiveThread(threadId) {
    const updated = await mutateThread(() => setInboxArchived(threadId, true))
    if (!updated) return
    if (selectedId === threadId) {
      setFilter("archive")
      setMobileDetailOpen(false)
    }
  }

  async function unarchiveThread(threadId) {
    const updated = await mutateThread(() => setInboxArchived(threadId, false))
    if (!updated) return
    if (selectedId === threadId) {
      setFilter("all")
      setMobileDetailOpen(false)
    }
  }

  function requestOrderStatusChange(orderStatus) {
    if (!selectedThread || selectedThread.status !== "active" || !selectedThread.listingName) return
    const currentStatus = selectedThread.orderStatus || "confirmed"
    if (orderStatus !== currentStatus) {
      setPendingOrderStatus({ threadId: selectedThread.id, currentStatus, orderStatus })
    }
  }

  async function confirmOrderStatusChange() {
    if (!pendingOrderStatus) return
    const { threadId, orderStatus } = pendingOrderStatus
    const thread = threads.find((item) => item.id === threadId)
    if (!thread || thread.status !== "active") {
      setPendingOrderStatus(null)
      setNotice("This order status could not be updated because the conversation is no longer active.")
      return
    }
    setPendingOrderStatus(null)
    const updated = await mutateThread(() => updateInboxOrderStatus(threadId, orderStatus))
    if (updated && ["delivered", "completed"].includes(orderStatus)) setFilter("delivered")
    else if (updated && filter === "delivered") setFilter("active-orders")
  }

  async function confirmDeliveryReceived() {
    if (!selectedThread || selectedThread.isFarmer || selectedThread.orderStatus !== "delivered") return
    if (!window.confirm("Confirm that you received this order? This will complete the order and update inventory.")) return
    await mutateThread(() => confirmInboxDelivery(selectedThread.id))
  }

  async function confirmRequestAction() {
    if (!pendingRequestAction || selectedThread?.id !== pendingRequestAction.threadId || selectedThread.status !== "pending") {
      setPendingRequestAction(null)
      setNotice("This order request could not be updated because it is no longer pending.")
      return
    }
    const { threadId, action } = pendingRequestAction
    setPendingRequestAction(null)
    const updated = await mutateThread(() => respondToInboxRequest(threadId, action))
    if (updated && action === "accept") setFilter("active-orders")
    if (updated && action === "reject") {
      setFilter("archive")
      setMobileDetailOpen(false)
    }
  }

  async function sendMessage(event) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || !selectedThread || selectedThread.status !== "active") return
    const updated = await mutateThread(() => sendInboxMessage(selectedThread.id, text))
    if (updated) {
      setDraft("")
    }
  }

  async function cancelSelectedOrder() {
    if (!selectedThread?.orderId || !window.confirm("Cancel this order?")) return
    setSaving(true)
    setNotice("")
    try {
      await cancelOrder(selectedThread.orderId)
      await loadInbox()
    } catch (error) {
      setNotice(error.response?.data?.message || "Could not cancel this order.")
    } finally {
      setSaving(false)
    }
  }

  function selectThread(threadId) {
    buyerProfileRequestRef.current += 1
    setBuyerProfile(null)
    setBuyerProfileThreadId(null)
    setBuyerProfileLoading(false)
    setBuyerProfileError("")
    setSelectedId(threadId)
    setMobileDetailOpen(true)
    setDraft("")
    setNotice("")
    setBuyerDialogOpen(false)
    setOrderDetailsDialogOpen(false)
    setPendingOrderStatus(null)
    setPendingRequestAction(null)
  }

  return (
    <main className="dashboard-main inbox-page" data-mobile-detail={mobileDetailOpen}>
      <header className="dashboard-topbar">
        <div className="dashboard-breadcrumb">Inbox</div>
        <button type="button" className="dashboard-avatar" aria-label="Account"><FarmerProfileAvatar /></button>
      </header>

      <div className="inbox-content">
        <header className="inbox-page-heading">
          <div>
            <p className="inbox-eyebrow">Messages</p>
            <h1 className="dashboard-page-title">Messages</h1>
            <p>Questions and order requests from buyers, plus reminders from AgriLink.</p>
          </div>
          <span className="inbox-preview-note"><ShieldCheck size={14} /> Synced to your account</span>
        </header>

        <div className="inbox-workspace">
          <aside className="inbox-list-pane" aria-label="Conversation list">
            <div className="inbox-list-heading">
              <h2>Conversations <span>{threads.filter((thread) => !thread.archived).length}</span></h2>
              <label className="inbox-search">
                <Search size={15} aria-hidden="true" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search messages" aria-label="Search conversations" />
              </label>
            </div>
            <div className="inbox-filters" role="group" aria-label="Filter conversations">
              {[
                { id: "all", label: "All" },
                { id: "requests", label: "Requests", count: pendingCount },
                { id: "active-orders", label: "Active Orders", count: activeOrdersCount },
                { id: "delivered", label: "Delivered", count: deliveredCount },
                { id: "archive", label: "Archive", count: archivedCount, icon: Archive },
              ].map((item) => (
                <button key={item.id} type="button" className={filter === item.id ? "is-active" : ""} aria-pressed={filter === item.id} onClick={() => setInboxFilter(item.id)}>
                  {item.icon && <item.icon size={13} aria-hidden="true" />}
                  {item.label}{item.count > 0 && <span>{item.count}</span>}
                </button>
              ))}
            </div>
            <div className="inbox-conversation-list">
              {loading ? <div className="inbox-empty-list"><Inbox size={25} /><p>Loading conversations...</p></div>
                : loadError ? <div className="inbox-empty-list" role="alert"><Inbox size={25} /><p>{loadError}</p><button type="button" onClick={loadInbox}>Try again</button></div>
                  : visibleThreads.length ? visibleThreads.map((thread) => (
                <ConversationCard
                  key={thread.id}
                  conversation={thread}
                  selected={thread.id === selectedId}
                  onSelect={() => selectThread(thread.id)}
                  onArchive={() => archiveThread(thread.id)}
                  onUnarchive={() => unarchiveThread(thread.id)}
                  onViewArchive={() => setInboxFilter("archive")}
                  disabled={saving}
                />
              )) : (
                <div className="inbox-empty-list"><Inbox size={25} /><p>No conversations found.</p></div>
              )}
            </div>
          </aside>

          <section key={selectedId} className="inbox-chat-pane" aria-label={selectedThread?.status === "pending" ? "Order request details" : "Selected conversation"}>
            {selectedThread ? (
              <>
                <header className={`inbox-chat-header${selectedThread.status !== "active" ? " is-request-header" : ""}`}>
                  <button type="button" className="inbox-back-button" onClick={() => setMobileDetailOpen(false)} aria-label="Back to conversations">
                    <ArrowLeft size={18} />
                  </button>
                  <span className="inbox-avatar" aria-hidden="true">{getInitials(selectedThread.isFarmer ? selectedThread.buyer?.fullName : selectedThread.customerName)}</span>
                  <div className="inbox-chat-identity">
                    <strong>{selectedThread.status === "active" ? selectedThread.customerName : buyerCancelledOrder ? "Order cancelled" : "Order request"}</strong>
                    <span>{selectedThread.status === "active" ? "Conversation open" : selectedThread.status === "pending" ? "Review buyer and order details" : buyerCancelledOrder ? "Cancelled by buyer" : "Order request declined"}</span>
                  </div>
                  <span className={`inbox-status-pill is-${selectedThread.archived ? "archived" : selectedThread.status}`}>
                    {selectedThread.archived ? "Archived" : selectedThread.status === "active" ? "Active chat" : selectedThread.status === "pending" ? "Needs response" : buyerCancelledOrder ? "Cancelled" : "Declined"}
                  </span>
                  {selectedThread.status === "active" && selectedThread.isFarmer && (
                    <button
                      type="button"
                      className="inbox-order-details-button"
                      onClick={() => {
                        setOrderDetailsDialogOpen(true)
                        void loadBuyerProfile(selectedThread)
                      }}
                      aria-label="View buyer and order details"
                      title="Buyer and order details"
                    >
                      <MoreVertical size={18} aria-hidden="true" />
                    </button>
                  )}
                </header>

                {selectedThread.status !== "active" ? (
                  <div className="inbox-request-review">
                    <section className="inbox-request-buyer">
                      <div className="inbox-request-avatar">
                        {selectedThread.buyer?.avatarUrl
                          ? <img src={selectedThread.buyer.avatarUrl} alt="" />
                          : <UserRound size={28} aria-hidden="true" />}
                      </div>
                      <div className="inbox-request-buyer-copy">
                        <span>Order request from</span>
                        <h2>{selectedThread.buyer?.fullName || selectedThread.customerName}</h2>
                        <strong><Building2 size={14} /> {selectedThread.buyer?.businessName || selectedThread.customerName}</strong>
                        <span><MapPin size={13} /> {selectedThread.buyer?.location || "Buyer location not provided"}</span>
                      </div>
                      <span className="inbox-request-received">{selectedThread.requestedAt || selectedThread.updatedAt}</span>
                    </section>

                    <section className="inbox-request-order">
                      <header>
                        <div className="inbox-request-order-icon"><PackageCheck size={18} /></div>
                        <div><span>Requested item</span><h3>{selectedThread.listingName || "Order item"}</h3></div>
                        <span className="inbox-request-order-status">{selectedThread.status === "pending" ? "Awaiting response" : buyerCancelledOrder ? "Cancelled by buyer" : "Declined"}</span>
                      </header>
                      <div className="inbox-request-order-grid">
                        <div><span>Quantity</span><strong>{selectedThread.quantity} {selectedThread.unit || "units"}</strong></div>
                        <div><span>Price per unit</span><strong>{money.format(selectedThread.listingPrice || 0)}</strong></div>
                        <div><span>Delivery</span><strong>{selectedThread.deliveryMethod || "To be arranged"}</strong></div>
                        <div><span>Requested delivery date</span><strong><CalendarDays size={13} /> {selectedThread.requestedDeliveryDate || "To be arranged"}</strong></div>
                      </div>
                      <div className="inbox-request-note"><span>Note from buyer</span><p>{selectedThread.requestNote || "No additional note provided."}</p></div>
                      <div className="inbox-request-total"><span>Order subtotal</span><strong>{money.format(selectedThread.subtotal ?? selectedThread.quantity * selectedThread.listingPrice)}</strong></div>
                    </section>

                    {selectedThread.status === "pending" && !selectedThread.archived && selectedThread.isFarmer ? (
                      <div className="inbox-request-actions">
                        <p>Accept the order to open a conversation with this buyer.</p>
                        <div>
                          <button type="button" className="inbox-decline-button" onClick={() => setPendingRequestAction({ threadId: selectedThread.id, action: "reject" })} disabled={saving}><X size={15} /> Reject</button>
                          <button
                            type="button"
                            className="inbox-view-buyer-button"
                            onClick={() => {
                              setBuyerDialogOpen(true)
                              void loadBuyerProfile(selectedThread)
                            }}
                          >
                            <UserRound size={15} /> View buyer
                          </button>
                          <button type="button" className="inbox-accept-button" onClick={() => setPendingRequestAction({ threadId: selectedThread.id, action: "accept" })} disabled={saving}><Check size={15} /> Accept</button>
                        </div>
                      </div>
                    ) : selectedThread.status === "pending" ? (
                      <div className="inbox-closed-notice">
                        Your order request is awaiting a response from the farmer.
                        {!selectedThread.isFarmer && selectedThread.orderId && (
                          <button type="button" onClick={cancelSelectedOrder} disabled={saving}>Cancel order</button>
                        )}
                      </div>
                    ) : (
                      <div className="inbox-closed-notice">
                        {buyerCancelledOrder
                          ? "You cancelled this order. The farmer will not fulfill it."
                          : selectedThread.archived && selectedThread.status === "pending"
                          ? "This request is archived. Restore it from the conversation menu to review it."
                          : "This order request was rejected. No conversation was started."}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="inbox-chat-body">
                      {selectedThread.listingName && selectedThread.quantity > 0 && selectedThread.isFarmer && (
                        <div className="inbox-order-summary">
                          <div className="inbox-order-icon"><MessageCircle size={17} /></div>
                          <div className="inbox-order-details">
                            <span>Order request for</span>
                            <strong>{selectedThread.listingName}</strong>
                            <small>{selectedThread.quantity} {selectedThread.unit || "units"} × {money.format(selectedThread.listingPrice || 0)} per unit</small>
                          </div>
                          <strong className="inbox-order-total">{money.format(selectedThread.subtotal ?? selectedThread.quantity * selectedThread.listingPrice)}</strong>
                        </div>
                      )}
                      {selectedThread.listingName && selectedThread.quantity > 0 && !selectedThread.isFarmer && (
                        <div className="inbox-order-status-control">
                          <label>Order status</label>
                          <div>
                            <span className={`inbox-order-status-badge is-${getEditableOrderStatus(selectedThread.orderStatus)}`}>{getOrderStatusLabel(selectedThread.orderStatus)}</span>
                            {selectedThread.orderId && ["confirmed", "preparing"].includes(selectedThread.orderStatus) && (
                              <button type="button" onClick={cancelSelectedOrder} disabled={saving}>Cancel order</button>
                            )}
                            {selectedThread.orderStatus === "delivered" && (
                              <button
                                type="button"
                                className="inbox-confirm-delivery-button"
                                onClick={confirmDeliveryReceived}
                                disabled={saving}
                              >
                                Confirm received
                              </button>
                            )}
                          </div>
                          {selectedThread.orderStatus === "delivered" && (
                            <small>Confirm receipt to complete the order and update inventory.</small>
                          )}
                        </div>
                      )}
                      {selectedThread.listingName && selectedThread.quantity > 0 && selectedThread.isFarmer && (
                        <div className="inbox-order-status-control">
                          <label htmlFor="order-status">Order status</label>
                          <div>
                            <span className={`inbox-order-status-badge is-${getEditableOrderStatus(selectedThread.orderStatus)}`}>
                              {getOrderStatusLabel(selectedThread.orderStatus)}
                            </span>
                            {!["delivered", "completed", "cancelled"].includes(selectedThread.orderStatus) && (
                              <select
                                id="order-status"
                                value={getEditableOrderStatus(selectedThread.orderStatus)}
                                onChange={(event) => requestOrderStatusChange(event.target.value)}
                                aria-label="Update order status"
                                disabled={saving}
                              >
                                {ORDER_STATUSES.map((status) => (
                                  <option key={status.value} value={status.value}>{status.label}</option>
                                ))}
                              </select>
                            )}
                          </div>
                          {selectedThread.orderStatus === "delivered"
                            ? <small>Waiting for the buyer to confirm receipt. Inventory will update after confirmation.</small>
                            : selectedThread.orderStatus === "completed"
                              ? <small>The buyer confirmed receipt. Inventory and listing stock have been updated.</small>
                              : !["cancelled"].includes(selectedThread.orderStatus)
                                ? <small>Manually update this order as it moves through fulfillment.</small>
                                : null}
                        </div>
                      )}
                      <div className="inbox-messages" aria-live="polite">
                        {selectedThread.messages.map((message) => (
                          <MessageCard key={message.id} message={message} own={Boolean(message.own)} />
                        ))}
                      </div>
                    </div>

                  <form className="inbox-composer" onSubmit={sendMessage}>
                    <input
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      placeholder="Write a reply..."
                      aria-label="Write a message"
                      disabled={saving}
                    />
                    <button type="submit" disabled={!draft.trim() || saving}><span>{saving ? "Sending..." : "Send"}</span><Send size={15} /></button>
                  </form>
                  </>
                )}
              </>
            ) : (
              <div className="inbox-select-prompt"><MessageCircle size={34} /><h2>Select a conversation</h2><p>Choose a message or order request to view its details.</p></div>
            )}
          </section>
        </div>

        {(notice || refreshError) && <p className="inbox-notice" role="status">{notice || `Inbox refresh failed: ${refreshError}`}</p>}
        <p className="inbox-disclaimer">Order requests, messages, and status updates are synced to your AgriLink account.</p>
      </div>

      {buyerDialogOpen && selectedThread && (
        <div className="inbox-buyer-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setBuyerDialogOpen(false)
        }}>
          <section className="inbox-buyer-modal" role="dialog" aria-modal="true" aria-labelledby="inbox-buyer-modal-title">
            <header>
              <div><span>Buyer profile</span><h2 id="inbox-buyer-modal-title">About the buyer</h2></div>
              <button type="button" onClick={() => setBuyerDialogOpen(false)} aria-label="Close buyer profile"><X size={19} /></button>
            </header>
            <BuyerProfileContent
              buyer={currentBuyerProfile}
              thread={selectedThread}
              loading={currentBuyerProfileLoading}
              error={currentBuyerProfileError}
            />
            <footer><button type="button" onClick={() => setBuyerDialogOpen(false)}>Close</button></footer>
          </section>
        </div>
      )}
      {orderDetailsDialogOpen && selectedThread?.status === "active" && (
        <div className="inbox-buyer-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setOrderDetailsDialogOpen(false)
        }}>
          <section className="inbox-buyer-modal inbox-order-details-modal" role="dialog" aria-modal="true" aria-labelledby="inbox-order-details-title">
            <header>
              <div><span>Conversation details</span><h2 id="inbox-order-details-title">Buyer and order</h2></div>
              <button type="button" onClick={() => setOrderDetailsDialogOpen(false)} aria-label="Close buyer and order details"><X size={19} /></button>
            </header>
            <BuyerProfileContent
              buyer={currentBuyerProfile}
              thread={selectedThread}
              loading={currentBuyerProfileLoading}
              error={currentBuyerProfileError}
            />
            <section className="inbox-modal-order-details" aria-label="Order details">
              <h3>Order details</h3>
              <dl>
                <div><dt>Item</dt><dd>{selectedThread.listingName || "Order item"}</dd></div>
                <div><dt>Order status</dt><dd>{getOrderStatusLabel(selectedThread.orderStatus)}</dd></div>
                <div><dt>Quantity</dt><dd>{selectedThread.quantity} {selectedThread.unit || "units"}</dd></div>
                <div><dt>Price per unit</dt><dd>{money.format(selectedThread.listingPrice || 0)}</dd></div>
                <div><dt>Delivery</dt><dd>{selectedThread.deliveryMethod || "To be arranged"}</dd></div>
                <div><dt>Requested delivery date</dt><dd>{selectedThread.requestedDeliveryDate || "To be arranged"}</dd></div>
                <div className="inbox-modal-order-note"><dt>Buyer note</dt><dd>{selectedThread.requestNote || "No additional note provided."}</dd></div>
                <div className="inbox-modal-order-total"><dt>Order subtotal</dt><dd>{money.format(selectedThread.subtotal ?? selectedThread.quantity * selectedThread.listingPrice)}</dd></div>
              </dl>
            </section>
            <p className="inbox-buyer-private-note">Only buyer details and orders shared with you are shown.</p>
            <footer><button type="button" onClick={() => setOrderDetailsDialogOpen(false)}>Close</button></footer>
          </section>
        </div>
      )}
      {(pendingOrderStatus || pendingRequestAction) && selectedThread?.id === (pendingOrderStatus?.threadId || pendingRequestAction?.threadId) && (
        <div className="inbox-buyer-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            setPendingOrderStatus(null)
            setPendingRequestAction(null)
          }
        }}>
          <section className="inbox-status-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="inbox-status-confirm-title">
            <div className="inbox-status-confirm-icon"><PackageCheck size={20} aria-hidden="true" /></div>
            <h2 id="inbox-status-confirm-title">
              {pendingRequestAction
                ? `${pendingRequestAction.action === "accept" ? "Accept" : "Reject"} this order request?`
                : "Change order status?"}
            </h2>
            <p>
              {pendingRequestAction
                ? pendingRequestAction.action === "accept"
                  ? `Accept the order from ${selectedThread.customerName} and open a conversation?`
                  : `Reject the order request from ${selectedThread.customerName}? This request will be archived.`
                : <>Update this order from <strong>{getOrderStatusLabel(pendingOrderStatus.currentStatus)}</strong> to <strong>{getOrderStatusLabel(pendingOrderStatus.orderStatus)}</strong>?</>}
            </p>
            <footer>
              <button type="button" className="inbox-status-cancel-button" disabled={saving} onClick={() => {
                setPendingOrderStatus(null)
                setPendingRequestAction(null)
              }}>{pendingRequestAction ? "Cancel" : "Keep current status"}</button>
              <button
                type="button"
                className={`inbox-status-confirm-button${pendingRequestAction?.action === "reject" ? " is-destructive" : ""}`}
                onClick={pendingRequestAction ? confirmRequestAction : confirmOrderStatusChange}
                disabled={saving}
              >
                {saving ? "Saving..." : pendingRequestAction ? `Confirm ${pendingRequestAction.action}` : "Confirm change"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </main>
  )
}

export default InboxPage