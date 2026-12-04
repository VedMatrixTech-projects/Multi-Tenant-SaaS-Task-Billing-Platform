import jwt from "jsonwebtoken";
import User from "../models/User.js";

export default async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: "Please log in to continue" });
    if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not configured");

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.userId).populate("company", "name slug");
    if (!user) return res.status(401).json({ message: "Account no longer exists" });

    req.user = user;
    next();
  } catch (_error) {
    return res.status(401).json({ message: "Your session is invalid or expired. Please log in again." });
  }
}
