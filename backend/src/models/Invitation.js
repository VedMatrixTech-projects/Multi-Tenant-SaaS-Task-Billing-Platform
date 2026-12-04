import mongoose from "mongoose";

const invitationSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, trim: true },
  role: { type: String, enum: ["PROJECT_MANAGER", "EMPLOYEE"], default: "EMPLOYEE" },
  company: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  acceptedAt: { type: Date, default: null },
  invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

invitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model("Invitation", invitationSchema);
