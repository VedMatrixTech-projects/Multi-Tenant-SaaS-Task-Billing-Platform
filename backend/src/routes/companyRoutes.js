import { Router } from "express";
import requireAuth from "../middleware/requireAuth.js";

const router = Router();
router.use(requireAuth);

// Company information is always taken from the authenticated user's tenant,
// never from a company ID supplied by the browser.
router.get("/workspace", (req, res) => {
  res.json({ company: req.user.company, member: {
    id: req.user._id, name: req.user.name, email: req.user.email, role: req.user.role
  }, message: "Welcome to your private company workspace" });
});
export default router;
