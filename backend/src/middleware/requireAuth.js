import jwt from "jsonwebtoken";
import User from "../models/User.js";

export default async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: "Please log in to continue" });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.userId).populate("company", "name slug isActive");
    if (!user || !user.isActive) return res.status(401).json({ message: "Account is unavailable" });
    if (user.role !== "SUPER_ADMIN" && (!user.company || !user.company.isActive)) {
      return res.status(403).json({ message: "This company workspace is currently inactive" });
    }
    req.user = user;
    next();
  } catch (_error) {
    return res.status(401).json({ message: "Your session is invalid or expired. Please log in again." });
  }
}
