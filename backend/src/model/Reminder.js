import mongoose from "mongoose"

const reminderSchema = new mongoose.Schema({
    inventory: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Inventory",
        required: true,
        index: true
    },
    owner: {
        type: String,
        required: true,
        index: true
    },
    reminderDate: {
        type: Date,
        required: true
    },
    stockLevel: {
        type: Number,
        required: true,
        min: 0
    },
    unit: {
        type: String,
        required: true
    },
    isActive: {
        type: Boolean,
        default: true,
        index: true
    },
    triggeredAt: {
        type: Date,
        default: null
    },
    triggeredBy: {
        type: String,
        enum: ["date", "stock"],
        default: null
    }
}, { timestamps: true })

reminderSchema.index({ inventory: 1, owner: 1 }, { unique: true })
reminderSchema.index({ isActive: 1, reminderDate: 1 })

const Reminder = mongoose.model("Reminder", reminderSchema)

export default Reminder
