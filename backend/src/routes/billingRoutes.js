import { Router } from "express";
import crypto from "crypto";
import mongoose from "mongoose";
import requireAuth from "../middleware/requireAuth.js";
import requireRole from "../middleware/requireRole.js";
import Subscription from "../models/Subscription.js";
import Invoice from "../models/Invoice.js";

const router = Router();
router.use(requireAuth, requireRole("COMPANY_ADMIN"));
const companyId = (req) => req.user.company?._id;
const plans = [
  { id: "FREE", name: "Free", monthlyPrice: 0, yearlyPrice: 0, maxMembers: 3, maxProjects: 2, features: ["Basic task management", "Up to 3 team members", "Up to 2 projects"] },
  { id: "STARTER", name: "Starter", monthlyPrice: 999, yearlyPrice: 9990, maxMembers: 15, maxProjects: 20, features: ["Everything in Free", "Up to 15 team members", "Up to 20 projects", "Email support"] },
  { id: "PRO", name: "Pro", monthlyPrice: 2499, yearlyPrice: 24990, maxMembers: 100, maxProjects: 100, features: ["Everything in Starter", "Up to 100 team members", "Up to 100 projects", "Priority support"] }
];
const money = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const nextPeriod = (cycle) => { const date = new Date(); date.setMonth(date.getMonth() + (cycle === "YEARLY" ? 12 : 1)); return date; };
const invoiceNo = () => "VMX-" + new Date().getFullYear() + "-" + crypto.randomBytes(4).toString("hex").toUpperCase();

async function getOrCreateSubscription(company) {
  let subscription = await Subscription.findOne({ company });
  if (!subscription) subscription = await Subscription.create({ company, plan: "FREE", status: "ACTIVE", currentPeriodStart: new Date(), currentPeriodEnd: nextPeriod("MONTHLY") });
  return subscription;
}

router.get("/plans", (_req, res) => res.json({ plans, currency: "INR" }));

router.get("/overview", async (req, res, next) => {
  try {
    const subscription = await getOrCreateSubscription(companyId(req));
    const [invoices, outstanding] = await Promise.all([
      Invoice.find({ company: companyId(req) }).sort({ issuedAt: -1 }).limit(50),
      Invoice.aggregate([{ $match: { company: new mongoose.Types.ObjectId(companyId(req)), status: "ISSUED" } }, { $group: { _id: null, total: { $sum: "$total" }, count: { $sum: 1 } } }])
    ]);
    res.json({ subscription, plan: plans.find((p) => p.id === subscription.plan), invoices, outstanding: outstanding[0] || { total: 0, count: 0 } });
  } catch (error) { next(error); }
});

router.put("/subscription", async (req, res, next) => {
  try {
    const plan = plans.find((item) => item.id === req.body.plan);
    const cycle = req.body.billingCycle === "YEARLY" ? "YEARLY" : "MONTHLY";
    if (!plan) return res.status(400).json({ message: "Choose a valid subscription plan" });
    const subscription = await getOrCreateSubscription(companyId(req));
    const pendingPlanInvoice = await Invoice.exists({ company: companyId(req), subscription: subscription._id, status: "ISSUED" });
    if (pendingPlanInvoice) return res.status(409).json({ message: "Please settle or void the outstanding subscription invoice before changing plans" });
    if (subscription.plan === plan.id && subscription.billingCycle === cycle && subscription.status !== "CANCELED") {
      return res.status(409).json({ message: "This plan and billing cycle are already selected" });
    }
    subscription.plan = plan.id;
    subscription.billingCycle = cycle;
    subscription.currentPeriodStart = new Date();
    subscription.currentPeriodEnd = nextPeriod(cycle);
    subscription.cancelAtPeriodEnd = false;
    subscription.status = plan.monthlyPrice === 0 ? "ACTIVE" : "PAST_DUE";
    await subscription.save();

    let invoice = null;
    const amount = cycle === "YEARLY" ? plan.yearlyPrice : plan.monthlyPrice;
    if (amount > 0) {
      invoice = await Invoice.create({
        company: companyId(req), subscription: subscription._id, invoiceNumber: invoiceNo(),
        items: [{ description: plan.name + " plan (" + cycle.toLowerCase() + ")", quantity: 1, unitPrice: amount, amount }],
        subtotal: amount, taxPercent: 0, taxAmount: 0, total: amount, dueDate: new Date(Date.now() + 7 * 86400000),
        notes: "Payment is recorded manually by your Company Admin. No online payment has been collected.", createdBy: req.user._id
      });
    }
    res.json({ subscription, invoice, message: invoice ? "Plan selected. An invoice has been generated and is awaiting payment." : "Free plan activated." });
  } catch (error) { next(error); }
});

router.post("/invoices", async (req, res, next) => {
  try {
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
    if (!rawItems.length || rawItems.length > 30) return res.status(400).json({ message: "Add between 1 and 30 invoice items" });
    const items = [];
    for (const item of rawItems) {
      const description = String(item.description || "").trim();
      const quantity = Number(item.quantity);
      const unitPrice = Number(item.unitPrice);
      if (!description || description.length > 200 || !Number.isInteger(quantity) || quantity < 1 || quantity > 10000 || !Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 100000000) {
        return res.status(400).json({ message: "Each item needs a description, whole-number quantity and valid non-negative unit price" });
      }
      items.push({ description, quantity, unitPrice: money(unitPrice), amount: money(quantity * unitPrice) });
    }
    const subtotal = money(items.reduce((sum, item) => sum + item.amount, 0));
    const taxPercent = Number(req.body.taxPercent || 0);
    if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) return res.status(400).json({ message: "Tax must be between 0 and 100 percent" });
    const taxAmount = money(subtotal * taxPercent / 100);
    const dueDate = req.body.dueDate ? new Date(req.body.dueDate) : new Date(Date.now() + 7 * 86400000);
    if (Number.isNaN(dueDate.getTime())) return res.status(400).json({ message: "Enter a valid due date" });
    const invoice = await Invoice.create({
      company: companyId(req), invoiceNumber: invoiceNo(), items, subtotal, taxPercent, taxAmount, total: money(subtotal + taxAmount),
      dueDate, notes: String(req.body.notes || "").slice(0, 1000), createdBy: req.user._id
    });
    res.status(201).json({ invoice });
  } catch (error) { next(error); }
});

router.post("/invoices/:id/mark-paid", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Invoice not found" });
    const invoice = await Invoice.findOne({ _id: req.params.id, company: companyId(req) });
    if (!invoice) return res.status(404).json({ message: "Invoice not found" });
    if (invoice.status !== "ISSUED") return res.status(409).json({ message: "Only issued invoices can be marked paid" });
    invoice.status = "PAID";
    invoice.paidAt = new Date();
    await invoice.save();
    if (invoice.subscription) {
      const currentSubscription = await Subscription.findOne({ _id: invoice.subscription, company: companyId(req) });
      if (currentSubscription && String(currentSubscription._id) === String(invoice.subscription)) {
        currentSubscription.status = "ACTIVE";
        await currentSubscription.save();
      }
    }
    res.json({ invoice, message: "Payment recorded manually. Verify receipt outside the platform before using this action." });
  } catch (error) { next(error); }
});

router.post("/invoices/:id/void", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Invoice not found" });
    const invoice = await Invoice.findOne({ _id: req.params.id, company: companyId(req) });
    if (!invoice) return res.status(404).json({ message: "Invoice not found" });
    if (invoice.status !== "ISSUED") return res.status(409).json({ message: "Only issued invoices can be voided" });
    invoice.status = "VOID";
    await invoice.save();
    res.json({ invoice, message: "Invoice voided" });
  } catch (error) { next(error); }
});

router.post("/subscription/cancel", async (req, res, next) => {
  try {
    const subscription = await getOrCreateSubscription(companyId(req));
    subscription.status = "CANCELED";
    subscription.cancelAtPeriodEnd = true;
    await subscription.save();
    res.json({ subscription, message: "Subscription marked canceled. No external payment service is connected." });
  } catch (error) { next(error); }
});

export default router;
