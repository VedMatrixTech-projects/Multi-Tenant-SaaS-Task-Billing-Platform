import mongoose from "mongoose";
const schema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  type: { type: String, enum: ["TASK_ASSIGNED", "TASK_UPDATED", "TASK_COMMENT", "PROJECT_CREATED", "BILLING", "TEAM"], required: true },
  title: { type: String, required: true, maxlength: 120 },
  message: { type: String, required: true, maxlength: 500 },
  link: { type: String, default: "" },
  readAt: { type: Date, default: null }
}, { timestamps: true });
schema.index({ company: 1, recipient: 1, createdAt: -1 });
export default mongoose.model("Notification", schema);
