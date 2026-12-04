import { Router } from "express";
import mongoose from "mongoose";
import requireAuth from "../middleware/requireAuth.js";
import requireRole from "../middleware/requireRole.js";
import User from "../models/User.js";
import Project from "../models/Project.js";
import Task from "../models/Task.js";
import Subscription from "../models/Subscription.js";
import { getPlan } from "../config/planCatalog.js";
import { notifyUsers, audit } from "../services/activity.js";

const router = Router();
router.use(requireAuth);
const companyId = (req) => req.user.company?._id;
const isAdmin = (req) => req.user.role === "COMPANY_ADMIN";
const isManager = (req) => req.user.role === "PROJECT_MANAGER";

async function canAccessProject(req, projectId) {
  if (!mongoose.isValidObjectId(projectId) || !companyId(req)) return null;
  const project = await Project.findOne({ _id: projectId, company: companyId(req) });
  if (!project) return null;
  if (isAdmin(req) || (isManager(req) && String(project.manager) === String(req.user._id))) return project;
  if (req.user.role === "EMPLOYEE") {
    const assigned = await Task.exists({ project: project._id, company: companyId(req), assignee: req.user._id });
    if (assigned) return project;
  }
  return null;
}

router.get("/projects", async (req, res, next) => {
  try {
    if (!companyId(req)) return res.status(403).json({ message: "A company workspace is required" });
    let filter = { company: companyId(req) };
    if (isManager(req)) filter.manager = req.user._id;
    if (req.user.role === "EMPLOYEE") {
      const taskProjectIds = await Task.distinct("project", { company: companyId(req), assignee: req.user._id });
      filter._id = { $in: taskProjectIds };
    }
    const projects = await Project.find(filter).populate("manager", "name email").sort({ updatedAt: -1 }).lean();
    const ids = projects.map((p) => p._id);
    const counts = await Task.aggregate([
      { $match: { company: new mongoose.Types.ObjectId(companyId(req)), project: { $in: ids } } },
      { $group: { _id: { project: "$project", status: "$status" }, count: { $sum: 1 } } }
    ]);
    const byProject = {};
    counts.forEach((item) => { const key = String(item._id.project); byProject[key] ||= {}; byProject[key][item._id.status] = item.count; });
    res.json({ projects: projects.map((p) => ({ ...p, taskCounts: byProject[String(p._id)] || {} })) });
  } catch (error) { next(error); }
});

router.post("/projects", requireRole("COMPANY_ADMIN"), async (req, res, next) => {
  try {
    const { name, description = "", managerId, startDate, dueDate } = req.body;
    const subscription = await Subscription.findOne({ company: companyId(req) });
    const limits = getPlan(subscription?.plan || "FREE");
    const projectCount = await Project.countDocuments({ company: companyId(req) });
    if (projectCount >= limits.maxProjects) {
      return res.status(403).json({ message: limits.name + " plan allows up to " + limits.maxProjects + " projects. Upgrade your plan to create more." });
    }
    if (!name?.trim() || !managerId || !mongoose.isValidObjectId(managerId)) return res.status(400).json({ message: "Project name and a valid Project Manager are required" });
    const manager = await User.findOne({ _id: managerId, company: companyId(req), role: "PROJECT_MANAGER", isActive: true });
    if (!manager) return res.status(400).json({ message: "Choose an active Project Manager from your company" });
    if (startDate && dueDate && new Date(dueDate) < new Date(startDate)) return res.status(400).json({ message: "Due date cannot be before the start date" });
    const project = await Project.create({ name, description, company: companyId(req), manager: manager._id, createdBy: req.user._id, startDate: startDate || null, dueDate: dueDate || null });
    await Promise.all([notifyUsers({ company: companyId(req), recipients: [manager._id], actor: req.user._id, type: "PROJECT_CREATED", title: "New project assigned", message: "You are the project manager for " + project.name }), audit({ company: companyId(req), actor: req.user._id, action: "PROJECT_CREATED", entityType: "Project", entityId: project._id, details: { label: project.name } })]);
    res.status(201).json({ project: await project.populate("manager", "name email") });
  } catch (error) { next(error); }
});

router.get("/projects/:projectId/tasks", async (req, res, next) => {
  try {
    const project = await canAccessProject(req, req.params.projectId);
    if (!project) return res.status(404).json({ message: "Project not found or access denied" });
    let filter = { company: companyId(req), project: project._id };
    if (req.user.role === "EMPLOYEE") filter.assignee = req.user._id;
    const tasks = await Task.find(filter).populate("assignee", "name email").populate("createdBy", "name").populate("comments.author", "name role").sort({ dueDate: 1, createdAt: -1 });
    res.json({ project, tasks });
  } catch (error) { next(error); }
});

router.post("/projects/:projectId/tasks", requireRole("COMPANY_ADMIN", "PROJECT_MANAGER"), async (req, res, next) => {
  try {
    const project = await canAccessProject(req, req.params.projectId);
    if (!project) return res.status(404).json({ message: "Project not found or access denied" });
    const { title, description = "", assigneeId, priority = "MEDIUM", dueDate } = req.body;
    if (!title?.trim() || !assigneeId || !mongoose.isValidObjectId(assigneeId)) return res.status(400).json({ message: "Task title and a valid assignee are required" });
    if (!["LOW", "MEDIUM", "HIGH", "URGENT"].includes(priority)) return res.status(400).json({ message: "Invalid task priority" });
    const assignee = await User.findOne({ _id: assigneeId, company: companyId(req), role: "EMPLOYEE", isActive: true });
    if (!assignee) return res.status(400).json({ message: "Choose an active employee from your company" });
    const task = await Task.create({ title, description, company: companyId(req), project: project._id, assignee: assignee._id, createdBy: req.user._id, priority, dueDate: dueDate || null });
    await Promise.all([notifyUsers({ company: companyId(req), recipients: [assignee._id], actor: req.user._id, type: "TASK_ASSIGNED", title: "New task assigned", message: "You were assigned: " + task.title, link: "/projects" }), audit({ company: companyId(req), actor: req.user._id, action: "TASK_CREATED", entityType: "Task", entityId: task._id, details: { label: task.title, project: project.name } })]);
    res.status(201).json({ task: await task.populate([{ path: "assignee", select: "name email" }, { path: "createdBy", select: "name" }]) });
  } catch (error) { next(error); }
});

router.patch("/tasks/:taskId", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.taskId)) return res.status(404).json({ message: "Task not found" });
    const task = await Task.findOne({ _id: req.params.taskId, company: companyId(req) });
    if (!task) return res.status(404).json({ message: "Task not found" });
    const previousStatus = task.status;
    const previousAssignee = String(task.assignee);
    const project = await Project.findOne({ _id: task.project, company: companyId(req) });
    const managerAccess = isManager(req) && project && String(project.manager) === String(req.user._id);
    const adminAccess = isAdmin(req);
    const assigneeAccess = req.user.role === "EMPLOYEE" && String(task.assignee) === String(req.user._id);
    if (!adminAccess && !managerAccess && !assigneeAccess) return res.status(403).json({ message: "You cannot update this task" });
    const allowed = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"];
    if (req.body.status !== undefined) {
      if (!allowed.includes(req.body.status)) return res.status(400).json({ message: "Invalid task status" });
      task.status = req.body.status;
    }
    if (adminAccess || managerAccess) {
      if (req.body.title !== undefined) task.title = req.body.title.trim();
      if (req.body.description !== undefined) task.description = req.body.description;
      if (req.body.priority !== undefined) {
        if (!["LOW", "MEDIUM", "HIGH", "URGENT"].includes(req.body.priority)) return res.status(400).json({ message: "Invalid task priority" });
        task.priority = req.body.priority;
      }
      if (req.body.dueDate !== undefined) task.dueDate = req.body.dueDate || null;
      if (req.body.assigneeId !== undefined) {
        if (!mongoose.isValidObjectId(req.body.assigneeId)) return res.status(400).json({ message: "Invalid assignee" });
        const assignee = await User.findOne({ _id: req.body.assigneeId, company: companyId(req), role: "EMPLOYEE", isActive: true });
        if (!assignee) return res.status(400).json({ message: "Assignee must be an active employee in this company" });
        task.assignee = assignee._id;
      }
    } else if (Object.keys(req.body).some((key) => key !== "status")) {
      return res.status(403).json({ message: "Employees can only update task status" });
    }
    await task.save();
    const recipients = [task.assignee, task.createdBy];
    await Promise.all([notifyUsers({ company: companyId(req), recipients, actor: req.user._id, type: "TASK_UPDATED", title: "Task updated", message: task.title + (previousStatus !== task.status ? " moved to " + task.status.replace("_", " ") : previousAssignee !== String(task.assignee) ? " was reassigned" : " details changed"), link: "/projects" }), audit({ company: companyId(req), actor: req.user._id, action: "TASK_UPDATED", entityType: "Task", entityId: task._id, details: { label: task.title, fromStatus: previousStatus, toStatus: task.status } })]);
    res.json({ task: await task.populate([{ path: "assignee", select: "name email" }, { path: "comments.author", select: "name role" }]) });
  } catch (error) { next(error); }
});

router.post("/tasks/:taskId/attachments", async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const rawUrl = String(req.body.url || "").trim();
    let parsed;
    try { parsed = new URL(rawUrl); } catch { return res.status(400).json({ message: "Enter a valid attachment URL" }); }
    if (!name || name.length > 120 || !["http:", "https:"].includes(parsed.protocol)) {
      return res.status(400).json({ message: "Attachment name and a valid HTTP(S) URL are required" });
    }
    const task = await Task.findOne({ _id: req.params.taskId, company: companyId(req) });
    if (!task) return res.status(404).json({ message: "Task not found" });
    const project = await Project.findOne({ _id: task.project, company: companyId(req) });
    const allowed = isAdmin(req) || (isManager(req) && String(project?.manager) === String(req.user._id)) ||
      (req.user.role === "EMPLOYEE" && String(task.assignee) === String(req.user._id));
    if (!allowed) return res.status(403).json({ message: "You cannot attach files to this task" });
    task.attachments.push({ name, url: parsed.toString(), addedBy: req.user._id });
    await task.save();
    const updated = await Task.findById(task._id).populate("attachments.addedBy", "name");
    await audit({ company: companyId(req), actor: req.user._id, action: "TASK_ATTACHMENT_ADDED", entityType: "Task", entityId: task._id, details: { label: task.title, attachmentName: name } });
    res.status(201).json({ attachments: updated.attachments });
  } catch (error) { next(error); }
});

router.post("/tasks/:taskId/comments", async (req, res, next) => {
  try {
    const body = String(req.body.body || "").trim();
    if (!body || body.length > 2000) return res.status(400).json({ message: "Comment must contain 1–2000 characters" });
    const task = await Task.findOne({ _id: req.params.taskId, company: companyId(req) });
    if (!task) return res.status(404).json({ message: "Task not found" });
    const project = await Project.findOne({ _id: task.project, company: companyId(req) });
    const allowed = isAdmin(req) || (isManager(req) && String(project?.manager) === String(req.user._id)) ||
      (req.user.role === "EMPLOYEE" && String(task.assignee) === String(req.user._id));
    if (!allowed) return res.status(403).json({ message: "You cannot comment on this task" });
    task.comments.push({ author: req.user._id, body });
    await task.save();
    await Promise.all([notifyUsers({ company: companyId(req), recipients: [task.assignee, task.createdBy], actor: req.user._id, type: "TASK_COMMENT", title: "New task comment", message: "A comment was added to " + task.title, link: "/projects" }), audit({ company: companyId(req), actor: req.user._id, action: "TASK_COMMENTED", entityType: "Task", entityId: task._id, details: { label: task.title } })]);
    const updated = await Task.findById(task._id).populate("comments.author", "name role");
    res.status(201).json({ comments: updated.comments });
  } catch (error) { next(error); }
});

router.get("/team-members", requireRole("COMPANY_ADMIN", "PROJECT_MANAGER"), async (req, res, next) => {
  try {
    const members = await User.find({ company: companyId(req), role: { $in: ["PROJECT_MANAGER", "EMPLOYEE"] }, isActive: true })
      .select("name email role").sort({ name: 1 });
    res.json({ members });
  } catch (error) { next(error); }
});

export default router;
