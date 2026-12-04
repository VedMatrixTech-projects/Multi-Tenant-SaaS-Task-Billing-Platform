import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Company from "../models/Company.js";
import requireAuth from "../middleware/requireAuth.js";

const router = Router();

function createToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "7d" });
}
function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role,
    company: user.company ? { id: user.company._id, name: user.company.name, slug: user.company.slug } : null };
}

router.post("/register", async (req, res, next) => {
  try {
    const { name, email, password, companyName } = req.body;
    if (![name, email, password, companyName].every((v) => typeof v === "string" && v.trim())) {
      return res.status(400).json({ message: "Name, email, password and company name are required" });
    }
    if (password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters" });
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.findOne({ email: normalizedEmail })) return res.status(409).json({ message: "An account with this email already exists" });

    const baseSlug = companyName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "company";
    let slug = baseSlug;
    let suffix = 1;
    while (await Company.exists({ slug })) slug = `${baseSlug}-${suffix++}`;

    const company = await Company.create({ name: companyName.trim(), slug, owner: new (await import("mongoose")).default.Types.ObjectId() });
    const user = await User.create({ name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 12), company: company._id, role: "COMPANY_ADMIN" });
    company.owner = user._id;
    await company.save();

    return res.status(201).json({ token: createToken(user._id), user: publicUser(await User.findById(user._id).populate("company", "name slug")) });
  } catch (error) { next(error); }
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: "Email and password are required" });
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password").populate("company", "name slug");
    if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ message: "Invalid email or password" });
    return res.json({ token: createToken(user._id), user: publicUser(user) });
  } catch (error) { next(error); }
});

router.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));
export default router;
