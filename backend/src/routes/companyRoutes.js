import { Router } from "express";
import requireAuth from "../middleware/requireAuth.js";
import requireRole from "../middleware/requireRole.js";
import User from "../models/User.js";
import Invitation from "../models/Invitation.js";
import crypto from "crypto";
import Subscription from "../models/Subscription.js";
import { getPlan } from "../config/planCatalog.js";
import { audit } from "../services/activity.js";

const router = Router();
router.use(requireAuth);

router.get("/workspace", (req, res) => {
  res.json({ company: req.user.company, member: {
    id: req.user._id, name: req.user.name, email: req.user.email, role: req.user.role
  }, message: "Welcome to your private company workspace" });
});

router.get("/dashboard", requireRole("COMPANY_ADMIN"), async (req, res, next) => {
  try {
    const companyId = req.user.company._id;
    const [totalEmployees, managers, employees, pendingInvitations] = await Promise.all([
      User.countDocuments({ company: companyId, role: { $in: ["PROJECT_MANAGER", "EMPLOYEE"] }, isActive: true }),
      User.countDocuments({ company: companyId, role: "PROJECT_MANAGER", isActive: true }),
      User.countDocuments({ company: companyId, role: "EMPLOYEE", isActive: true }),
      Invitation.countDocuments({ company: companyId, acceptedAt: null, expiresAt: { $gt: new Date() } })
    ]);
    res.json({ company: req.user.company, stats: { totalEmployees, managers, employees, pendingInvitations } });
  } catch (error) { next(error); }
});

router.get("/employees", requireRole("COMPANY_ADMIN"), async (req, res, next) => {
  try {
    const users = await User.find({ company: req.user.company._id, role: { $in: ["PROJECT_MANAGER", "EMPLOYEE"] } })
      .select("name email role isActive createdAt").sort({ createdAt: -1 });
    res.json({ employees: users });
  } catch (error) { next(error); }
});

router.post("/invitations", requireRole("COMPANY_ADMIN"), async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const role = req.body.role === "PROJECT_MANAGER" ? "PROJECT_MANAGER" : "EMPLOYEE";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Enter a valid email address" });
    if (await User.exists({ email })) return res.status(409).json({ message: "This email already has an account" });
    const subscription = await Subscription.findOne({ company: req.user.company._id });
    const limits = getPlan(subscription?.plan || "FREE");
    const [activeMembers, pendingInvites] = await Promise.all([
      User.countDocuments({ company: req.user.company._id, role: { $in: ["PROJECT_MANAGER", "EMPLOYEE"] }, isActive: true }),
      Invitation.countDocuments({ company: req.user.company._id, acceptedAt: null, expiresAt: { $gt: new Date() } })
    ]);
    if (activeMembers + pendingInvites >= limits.maxMembers) {
      return res.status(403).json({ message: limits.name + " plan allows up to " + limits.maxMembers + " team members. Upgrade your plan to invite more." });
    }
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    await Invitation.create({ email, role, company: req.user.company._id, tokenHash,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), invitedBy: req.user._id });
    await audit({ company: req.user.company._id, actor: req.user._id, action: "TEAM_INVITED", entityType: "Invitation", details: { label: email, role } });
    const baseUrl = process.env.CLIENT_URL || "http://localhost:5173";
    res.status(201).json({ message: "Invitation created. Share this link with the employee.", invitation: {
      email, role, expiresInDays: 7, inviteUrl: baseUrl + "/accept-invitation?token=" + rawToken
    } });
  } catch (error) { next(error); }
});

router.patch("/employees/:id", requireRole("COMPANY_ADMIN"), async (req, res, next) => {
  try {
    const { role, isActive } = req.body;
    if (role !== undefined && !["PROJECT_MANAGER", "EMPLOYEE"].includes(role)) {
      return res.status(400).json({ message: "Role must be PROJECT_MANAGER or EMPLOYEE" });
    }
    const update = {};
    if (role !== undefined) update.role = role;
    if (isActive !== undefined) update.isActive = Boolean(isActive);
    const employee = await User.findOneAndUpdate(
      { _id: req.params.id, company: req.user.company._id, role: { $in: ["PROJECT_MANAGER", "EMPLOYEE"] } },
      { $set: update }, { new: true, runValidators: true }
    ).select("name email role isActive");
    if (!employee) return res.status(404).json({ message: "Employee not found in your company" });
    await audit({ company: req.user.company._id, actor: req.user._id, action: "TEAM_MEMBER_UPDATED", entityType: "User", entityId: employee._id, details: { label: employee.name, role: employee.role, isActive: employee.isActive } });
    res.json({ employee });
  } catch (error) { next(error); }
});

router.delete("/invitations/:id", requireRole("COMPANY_ADMIN"), async (req, res, next) => {
  try {
    const invite = await Invitation.findOneAndDelete({ _id: req.params.id, company: req.user.company._id, acceptedAt: null });
    if (!invite) return res.status(404).json({ message: "Pending invitation not found" });
    res.json({ message: "Invitation cancelled" });
  } catch (error) { next(error); }
});

export default router;
