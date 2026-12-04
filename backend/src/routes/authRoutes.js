import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import User from "../models/User.js";
import Company from "../models/Company.js";
import Invitation from "../models/Invitation.js";
import requireAuth from "../middleware/requireAuth.js";

const router = Router();
const makeToken = (userId) => jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "7d" });
const safeUser = (user) => ({
  id: user._id, name: user.name, email: user.email, role: user.role,
  company: user.company ? { id: user.company._id, name: user.company.name, slug: user.company.slug } : null
});

router.post("/register", async (req, res, next) => {
  try {
    const { name, email, password, companyName } = req.body;
    if (![name, email, password, companyName].every((v) => typeof v === "string" && v.trim())) {
      return res.status(400).json({ message: "Name, email, password and company name are required" });
    }
    if (password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters" });
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.findOne({ email: normalizedEmail })) return res.status(409).json({ message: "Email already registered" });
    const base = companyName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "company";
    let slug = base, n = 1;
    while (await Company.exists({ slug })) slug = base + "-" + n++;
    const company = await Company.create({ name: companyName.trim(), slug, owner: new (await import("mongoose")).default.Types.ObjectId() });
    const user = await User.create({ name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 12), company: company._id, role: "COMPANY_ADMIN" });
    company.owner = user._id;
    await company.save();
    const populated = await User.findById(user._id).populate("company", "name slug");
    return res.status(201).json({ token: makeToken(user._id), user: safeUser(populated) });
  } catch (error) { next(error); }
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: "Email and password are required" });
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password").populate("company", "name slug");
    if (!user || !user.isActive || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    return res.json({ token: makeToken(user._id), user: safeUser(user) });
  } catch (error) { next(error); }
});

router.get("/me", requireAuth, (req, res) => res.json({ user: safeUser(req.user) }));

router.post("/accept-invitation", async (req, res, next) => {
  try {
    const { token, name, password } = req.body;
    if (!token || !name?.trim() || !password) return res.status(400).json({ message: "Invitation token, name and password are required" });
    if (password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters" });
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const invite = await Invitation.findOne({ tokenHash, acceptedAt: null, expiresAt: { $gt: new Date() } }).populate("company", "name slug");
    if (!invite) return res.status(400).json({ message: "Invitation is invalid or expired" });
    if (await User.exists({ email: invite.email })) return res.status(409).json({ message: "An account already exists for this email" });
    const user = await User.create({
      name: name.trim(), email: invite.email, password: await bcrypt.hash(password, 12),
      role: invite.role, company: invite.company._id
    });
    invite.acceptedAt = new Date();
    await invite.save();
    const populated = await User.findById(user._id).populate("company", "name slug");
    return res.status(201).json({ token: makeToken(user._id), user: safeUser(populated) });
  } catch (error) { next(error); }
});

export default router;
