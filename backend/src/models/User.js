import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, minlength: 8, select: false },
  role: { type: String, enum: ["SUPER_ADMIN", "COMPANY_ADMIN", "PROJECT_MANAGER", "EMPLOYEE"], default: "EMPLOYEE" },
  company: { type: mongoose.Schema.Types.ObjectId, ref: "Company", default: null },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.model("User", userSchema);
