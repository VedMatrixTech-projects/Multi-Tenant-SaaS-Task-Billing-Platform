import mongoose from "mongoose";

const invoiceSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
  subscription: { type: mongoose.Schema.Types.ObjectId, ref: "Subscription", default: null },
  invoiceNumber: { type: String, required: true, unique: true },
  items: [{ description: { type: String, required: true }, quantity: { type: Number, min: 1, required: true }, unitPrice: { type: Number, min: 0, required: true }, amount: { type: Number, min: 0, required: true } }],
  subtotal: { type: Number, required: true, min: 0 },
  taxPercent: { type: Number, default: 0, min: 0, max: 100 },
  taxAmount: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true, min: 0 },
  currency: { type: String, default: "INR", uppercase: true },
  status: { type: String, enum: ["ISSUED", "PAID", "VOID"], default: "ISSUED" },
  issuedAt: { type: Date, default: Date.now },
  dueDate: { type: Date, required: true },
  paidAt: { type: Date, default: null },
  notes: { type: String, maxlength: 1000, default: "" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

export default mongoose.model("Invoice", invoiceSchema);
