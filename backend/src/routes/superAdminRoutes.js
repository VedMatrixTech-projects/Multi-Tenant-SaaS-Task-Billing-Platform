import { Router } from "express";
import requireAuth from "../middleware/requireAuth.js";
import requireRole from "../middleware/requireRole.js";
import Company from "../models/Company.js";
import User from "../models/User.js";

const router = Router();
router.use(requireAuth, requireRole("SUPER_ADMIN"));

router.get("/dashboard", async (_req, res, next) => {
  try {
    const [companies, totalUsers, activeUsers] = await Promise.all([
      Company.find().populate("owner", "name email").sort({ createdAt: -1 }),
      User.countDocuments(),
      User.countDocuments({ isActive: true })
    ]);
    const ids = companies.map((company) => company._id);
    const grouped = await User.aggregate([
      { $match: { company: { $in: ids } } },
      { $group: { _id: "$company", members: { $sum: 1 }, activeMembers: { $sum: { $cond: ["$isActive", 1, 0] } } } }
    ]);
    const counts = new Map(grouped.map((item) => [String(item._id), item]));
    res.json({
      stats: { totalCompanies: companies.length, totalUsers, activeUsers },
      companies: companies.map((company) => ({
        id: company._id, name: company.name, slug: company.slug, isActive: company.isActive,
        owner: company.owner, createdAt: company.createdAt,
        members: counts.get(String(company._id))?.members || 0,
        activeMembers: counts.get(String(company._id))?.activeMembers || 0
      }))
    });
  } catch (error) { next(error); }
});

router.patch("/companies/:id/status", async (req, res, next) => {
  try {
    const company = await Company.findByIdAndUpdate(req.params.id, { $set: { isActive: Boolean(req.body.isActive) } }, { new: true });
    if (!company) return res.status(404).json({ message: "Company not found" });
    res.json({ company: { id: company._id, name: company.name, isActive: company.isActive } });
  } catch (error) { next(error); }
});
export default router;
