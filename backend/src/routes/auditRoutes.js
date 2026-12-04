import { Router } from "express";
import requireAuth from "../middleware/requireAuth.js";
import requireRole from "../middleware/requireRole.js";
import AuditLog from "../models/AuditLog.js";
const router = Router();
router.use(requireAuth, requireRole("COMPANY_ADMIN"));
router.get("/", async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 30, 1), 100);
    const logs = await AuditLog.find({ company: req.user.company._id }).populate("actor", "name email").sort({ createdAt: -1 }).limit(limit).lean();
    res.json({ logs });
  } catch (error) { next(error); }
});
export default router;
