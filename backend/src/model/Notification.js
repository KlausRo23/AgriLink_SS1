import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
  recipient: {
    type: String,
    required: true
  },

  type: {
    type: String,
    enum: ["REMINDER", "MESSAGE", "NEW_LISTING", "ORDER", "REPORT_UPDATE", "ACCOUNT_WARNING", "FLAG_DISMISSED", "VERIFICATION_UPDATE"],
    required: true
  },

  referenceModel: {
    type: String,
    enum: ["Reminder", "Inventory", "Message", "Listing", "Order", "InboxConversation", "Complaint", "FraudFlag", "Verification"],
    required: true
  },

  referenceId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: "referenceModel"
  },

  eventKey: {
    type: String,
    required: true
  },

  title: {
    type: String,
    required: true,
    maxlength: 120
  },

  message: {
    type: String,
    required: true,
    maxlength: 500
  },

  isRead: {
    type: Boolean,
    default: false
  }

}, { timestamps: true });

notificationSchema.index({ recipient: 1, createdAt: -1 })
notificationSchema.index(
  { recipient: 1, eventKey: 1 },
  { unique: true, partialFilterExpression: { eventKey: { $type: "string" } } }
)

const Notification = mongoose.model("Notification", notificationSchema);

export default Notification