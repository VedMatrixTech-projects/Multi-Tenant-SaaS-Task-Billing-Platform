import mongoose from "mongoose";

const subscriptionSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, unique: true },
  plan: { type: String, enum: ["FREE", "STARTER", "PRO"], default: "FREE" },
  billingCycle: { type: String, enum: ["MONTHLY", "YEARLY"], default: "MONTHLY" },
  status: { type: String, enum: ["ACTIVE", "PAST_DUE", "CANCELED"], default: "ACTIVE" },
  currentPeriodStart: { type: Date, default: Date.now },
  currentPeriodEnd: { type: Date },
  cancelAtPeriodEnd: { type: Boolean, default: false }
}, { timestamps: true });

export default mongoose.model("Subscription", subscriptionSchema);
