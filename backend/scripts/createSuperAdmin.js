import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";

dotenv.config();
async function main() {
  if (!process.env.MONGO_URI || !process.env.SUPER_ADMIN_NAME || !process.env.SUPER_ADMIN_EMAIL || !process.env.SUPER_ADMIN_PASSWORD) {
    throw new Error("Set MONGO_URI, SUPER_ADMIN_NAME, SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD in backend/.env");
  }
  if (process.env.SUPER_ADMIN_PASSWORD.length < 12) throw new Error("Super Admin password must be at least 12 characters");
  await mongoose.connect(process.env.MONGO_URI);
  const email = process.env.SUPER_ADMIN_EMAIL.trim().toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = "SUPER_ADMIN";
    existing.company = null;
    existing.isActive = true;
    existing.password = await bcrypt.hash(process.env.SUPER_ADMIN_PASSWORD, 12);
    existing.name = process.env.SUPER_ADMIN_NAME.trim();
    await existing.save();
    console.log("Existing account promoted to Super Admin.");
  } else {
    await User.create({
      name: process.env.SUPER_ADMIN_NAME.trim(), email,
      password: await bcrypt.hash(process.env.SUPER_ADMIN_PASSWORD, 12),
      role: "SUPER_ADMIN", company: null
    });
    console.log("Super Admin account created.");
  }
  await mongoose.disconnect();
}
main().catch(async (error) => {
  console.error(error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
