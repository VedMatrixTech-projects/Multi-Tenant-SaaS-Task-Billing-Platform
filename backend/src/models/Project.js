import mongoose from "mongoose";

const projectSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 2000, default: "" },
  company: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
  manager: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  status: { type: String, enum: ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED"], default: "PLANNING" },
  startDate: { type: Date, default: null },
  dueDate: { type: Date, default: null }
}, { timestamps: true });

projectSchema.index({ company: 1, status: 1 });
export default mongoose.model("Project", projectSchema);
