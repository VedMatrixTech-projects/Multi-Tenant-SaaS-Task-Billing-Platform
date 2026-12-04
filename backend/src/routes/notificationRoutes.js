import { Router } from "express";
import mongoose from "mongoose";
import requireAuth from "../middleware/requireAuth.js";
import Notification from "../models/Notification.js";
const router = Router();
router.use(requireAuth);
const scope = (req) => ({ company: req.user.company?._id, recipient: req.user._id });
router.get("/", async (req, res, next) => {
  try {
    if (!req.user.company) return res.json({ notifications: [], unreadCount: 0 });
    const [notifications, unreadCount] = await Promise.all([
      Notification.find(scope(req)).populate("actor", "name").sort({ createdAt: -1 }).limit(40).lean(),
      Notification.countDocuments({ ...scope(req), readAt: null })
    ]);
    res.json({ notifications, unreadCount });
  } catch (error) { next(error); }
});
router.patch("/:id/read", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Notification not found" });
    const item = await Notification.findOneAndUpdate({ _id: req.params.id, ...scope(req) }, { $set: { readAt: new Date() } }, { new: true });
    if (!item) return res.status(404).json({ message: "Notification not found" });
    res.json({ notification: item });
  } catch (error) { next(error); }
});
router.post("/read-all", async (req, res, next) => {
  try {
    await Notification.updateMany({ ...scope(req), readAt: null }, { $set: { readAt: new Date() } });
    res.json({ message: "All notifications marked as read" });
  } catch (error) { next(error); }
});
export default router;
