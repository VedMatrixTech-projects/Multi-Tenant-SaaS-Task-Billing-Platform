const STORE_KEY = "taskflow_demo_database_v1";
const SESSION_KEY = "token";

const id = () => globalThis.crypto?.randomUUID?.() || "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2);
const now = () => new Date().toISOString();
const parse = (value) => { try { return JSON.parse(value); } catch { return null; } };
const clone = (value) => JSON.parse(JSON.stringify(value));

function initialData() {
  const companyId = "company-demo";
  const company = { _id: companyId, id: companyId, name: "Ved Matrix Technologies", slug: "ved-matrix-technologies", isActive: true };
  const people = [
    { _id: "user-admin", name: "Demo Company Admin", email: "admin@demo.com", password: "Demo@123", role: "COMPANY_ADMIN", company: companyId, isActive: true },
    { _id: "user-manager", name: "Demo Project Manager", email: "manager@demo.com", password: "Demo@123", role: "PROJECT_MANAGER", company: companyId, isActive: true },
    { _id: "user-employee", name: "Demo Employee", email: "employee@demo.com", password: "Demo@123", role: "EMPLOYEE", company: companyId, isActive: true },
    { _id: "user-super", name: "Platform Super Admin", email: "superadmin@demo.com", password: "Demo@123", role: "SUPER_ADMIN", company: null, isActive: true }
  ];
  const projectId = "project-demo";
  const taskId = "task-demo";
  return {
    companies: [company], users: people, invitations: [],
    projects: [{ _id: projectId, company: companyId, name: "Website Revamp", description: "Refresh the company website and improve the customer experience.", manager: "user-manager", status: "IN_PROGRESS", startDate: now(), dueDate: null, createdAt: now() }],
    tasks: [{ _id: taskId, company: companyId, project: projectId, title: "Prepare homepage wireframe", description: "Create the first homepage layout for review.", assignee: "user-employee", creator: "user-manager", priority: "HIGH", status: "IN_PROGRESS", dueDate: null, comments: [{ _id: id(), author: "user-manager", body: "Please share the first draft for feedback.", createdAt: now() }], attachments: [], createdAt: now() }],
    subscriptions: [{ company: companyId, plan: "FREE", status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodEnd: null }],
    invoices: [], notifications: [], audit: []
  };
}

function db() {
  let value = parse(localStorage.getItem(STORE_KEY));
  if (!value || !Array.isArray(value.users)) {
    value = initialData();
    localStorage.setItem(STORE_KEY, JSON.stringify(value));
  }
  return value;
}
function save(data) { localStorage.setItem(STORE_KEY, JSON.stringify(data)); }
function userById(data, userId) { return data.users.find((u) => u._id === userId); }
function currentUser(data) {
  const token = localStorage.getItem(SESSION_KEY);
  if (!token) return null;
  const userId = token.replace("local-session:", "");
  const user = userById(data, userId);
  if (!user || !user.isActive) return null;
  const company = data.companies.find((c) => c._id === user.company);
  return { ...user, password: undefined, company: company ? { ...company } : null };
}
function requireUser(data) {
  const user = currentUser(data);
  if (!user) throw new Error("Please sign in to continue.");
  return user;
}
function requireAdmin(user) {
  if (user.role !== "COMPANY_ADMIN") throw new Error("Only a Company Admin can perform this action.");
}
function tenantId(user) {
  if (!user.company?._id && !user.company) throw new Error("This action requires a company workspace.");
  return user.company?._id || user.company;
}
function person(data, userId) {
  const u = userById(data, userId);
  return u ? { _id: u._id, name: u.name, email: u.email, role: u.role, isActive: u.isActive } : null;
}
function audit(data, user, action, entityType, details = {}) {
  data.audit.unshift({ _id: id(), company: tenantId(user), actor: user._id, action, entityType, details, createdAt: now() });
}
function notify(data, user, recipientId, type, title, message) {
  if (!recipientId || recipientId === user._id) return;
  data.notifications.unshift({ _id: id(), company: tenantId(user), recipient: recipientId, actor: user._id, type, title, message, link: "", readAt: null, createdAt: now() });
}
function projectView(data, project) {
  const manager = person(data, project.manager);
  const counts = {};
  data.tasks.filter((t) => t.project === project._id).forEach((t) => { counts[t.status] = (counts[t.status] || 0) + 1; });
  return { ...project, manager, taskCounts: counts };
}
function taskView(data, task) {
  return { ...task, assignee: person(data, task.assignee), creator: person(data, task.creator),
    comments: (task.comments || []).map((c) => ({ ...c, author: person(data, c.author) })) };
}
function planList() {
  return [
    { id: "FREE", name: "Free", monthlyPrice: 0, yearlyPrice: 0, maxMembers: 3, maxProjects: 2, features: ["3 team members", "2 projects", "Task board"] },
    { id: "STARTER", name: "Starter", monthlyPrice: 999, yearlyPrice: 9990, maxMembers: 15, maxProjects: 20, features: ["15 team members", "20 projects", "Billing records"] },
    { id: "PRO", name: "Pro", monthlyPrice: 2499, yearlyPrice: 24990, maxMembers: 100, maxProjects: 100, features: ["100 team members", "100 projects", "Full team workflows"] }
  ];
}
function subscriptionFor(data, companyId) {
  let sub = data.subscriptions.find((s) => s.company === companyId);
  if (!sub) { sub = { company: companyId, plan: "FREE", status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodEnd: null }; data.subscriptions.push(sub); }
  return sub;
}
function invoiceTotals(items, taxPercent) {
  const subtotal = items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unitPrice), 0);
  const tax = subtotal * Number(taxPercent || 0) / 100;
  return { subtotal, tax, total: subtotal + tax };
}
function newInvoice(data, user, items, taxPercent = 0, dueDate = null, description = "Custom invoice") {
  const totals = invoiceTotals(items, taxPercent);
  const count = data.invoices.filter((i) => i.company === tenantId(user)).length + 1;
  const invoice = { _id: id(), company: tenantId(user), invoiceNumber: "INV-" + new Date().getFullYear() + "-" + String(count).padStart(4, "0"), items, taxPercent: Number(taxPercent || 0), ...totals, status: "ISSUED", issuedAt: now(), dueDate: dueDate || null, description };
  data.invoices.unshift(invoice);
  return invoice;
}

export async function localApi(path, options = {}) {
  const data = db();
  const method = options.method || "GET";
  const body = options.body ? JSON.parse(options.body) : {};
  const url = new URL(path, "http://local.demo");
  const route = url.pathname;
  const parts = route.split("/").filter(Boolean);

  if (route === "/auth/register" && method === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    if (data.users.some((u) => u.email === email)) throw new Error("An account with this email already exists.");
    if (!body.name || !body.companyName || !email || !body.password) throw new Error("Complete all required fields.");
    const company = { _id: id(), id: "", name: body.companyName.trim(), slug: body.companyName.toLowerCase().replace(/[^a-z0-9]+/g, "-"), isActive: true };
    company.id = company._id; data.companies.push(company);
    const user = { _id: id(), name: body.name.trim(), email, password: body.password, role: "COMPANY_ADMIN", company: company._id, isActive: true };
    data.users.push(user); subscriptionFor(data, company._id); save(data);
    localStorage.setItem(SESSION_KEY, "local-session:" + user._id);
    return { token: "local-session:" + user._id, user: { ...user, password: undefined, company } };
  }
  if (route === "/auth/login" && method === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    const user = data.users.find((u) => u.email === email && u.password === body.password);
    if (!user || !user.isActive) throw new Error("Invalid email or password, or this account is inactive.");
    const token = "local-session:" + user._id; localStorage.setItem(SESSION_KEY, token);
    const company = data.companies.find((c) => c._id === user.company);
    return { token, user: { ...user, password: undefined, company: company || null } };
  }
  if (route === "/auth/me") {
    const user = requireUser(data); return { user };
  }
  if (route === "/auth/accept-invitation" && method === "POST") {
    const invite = data.invitations.find((i) => i.token === body.token && !i.acceptedAt && new Date(i.expiresAt) > new Date());
    if (!invite) throw new Error("This invitation is invalid or has expired.");
    if (!body.name || !body.password) throw new Error("Enter your name and password.");
    const user = { _id: id(), name: body.name, email: invite.email, password: body.password, role: invite.role, company: invite.company, isActive: true };
    data.users.push(user); invite.acceptedAt = now(); save(data);
    const token = "local-session:" + user._id; localStorage.setItem(SESSION_KEY, token);
    const company = data.companies.find((c) => c._id === user.company);
    return { token, user: { ...user, password: undefined, company } };
  }

  const user = requireUser(data);
  const companyId = user.company?._id || user.company || null;
  if (route === "/company/workspace") return { company: user.company, member: { id: user._id, name: user.name, email: user.email, role: user.role }, message: "Welcome to your local workspace" };
  if (route === "/company/dashboard") {
    requireAdmin(user);
    const members = data.users.filter((u) => u.company === companyId && ["PROJECT_MANAGER", "EMPLOYEE"].includes(u.role) && u.isActive);
    return { company: user.company, stats: { totalEmployees: members.length, managers: members.filter((u) => u.role === "PROJECT_MANAGER").length, employees: members.filter((u) => u.role === "EMPLOYEE").length, pendingInvitations: data.invitations.filter((i) => i.company === companyId && !i.acceptedAt && new Date(i.expiresAt) > new Date()).length } };
  }
  if (route === "/company/employees") {
    requireAdmin(user);
    return { employees: data.users.filter((u) => u.company === companyId && ["PROJECT_MANAGER", "EMPLOYEE"].includes(u.role)).map((u) => person(data, u._id)) };
  }
  if (route === "/team-members") return { members: data.users.filter((u) => u.company === companyId && u.isActive && ["PROJECT_MANAGER", "EMPLOYEE"].includes(u.role)).map((u) => person(data, u._id)) };
  if (route === "/company/invitations" && method === "POST") {
    requireAdmin(user);
    const email = String(body.email || "").trim().toLowerCase();
    if (!email.includes("@")) throw new Error("Enter a valid email address.");
    if (data.users.some((u) => u.email === email)) throw new Error("This email already has an account.");
    if (data.invitations.some((i) => i.email === email && i.company === companyId && !i.acceptedAt)) throw new Error("An invitation is already pending for this email.");
    const invite = { _id: id(), email, role: body.role === "PROJECT_MANAGER" ? "PROJECT_MANAGER" : "EMPLOYEE", company: companyId, token: id() + id(), expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(), acceptedAt: null };
    data.invitations.push(invite); audit(data, user, "TEAM_INVITED", "Invitation", { label: email, role: invite.role }); save(data);
    const base = window.location.origin;
    return { invitation: { email, role: invite.role, inviteUrl: base + "/?token=" + invite.token } };
  }
  if (route.startsWith("/company/employees/") && method === "PATCH") {
    requireAdmin(user);
    const member = data.users.find((u) => u._id === parts[2] && u.company === companyId && ["PROJECT_MANAGER", "EMPLOYEE"].includes(u.role));
    if (!member) throw new Error("Employee not found.");
    if (body.role) member.role = body.role;
    if (body.isActive !== undefined) member.isActive = Boolean(body.isActive);
    audit(data, user, "TEAM_MEMBER_UPDATED", "User", { label: member.name, role: member.role, isActive: member.isActive }); save(data);
    return { employee: person(data, member._id) };
  }
  if (route.startsWith("/super-admin/")) {
    if (user.role !== "SUPER_ADMIN") throw new Error("Super Admin access only.");
    if (route === "/super-admin/dashboard") return { stats: { totalCompanies: data.companies.length, totalUsers: data.users.length, activeUsers: data.users.filter((u) => u.isActive).length }, companies: data.companies.map((c) => ({ ...c, owner: person(data, data.users.find((u) => u.company === c._id && u.role === "COMPANY_ADMIN")?._id), members: data.users.filter((u) => u.company === c._id).length, activeMembers: data.users.filter((u) => u.company === c._id && u.isActive).length })) };
    if (route.endsWith("/status") && method === "PATCH") {
      const c = data.companies.find((x) => x._id === parts[2]); if (!c) throw new Error("Company not found.");
      c.isActive = Boolean(body.isActive); save(data); return { company: c };
    }
  }
  if (route === "/projects" && method === "GET") {
    const projects = data.projects.filter((p) => p.company === companyId && (user.role === "COMPANY_ADMIN" || (user.role === "PROJECT_MANAGER" ? p.manager === user._id : data.tasks.some((t) => t.project === p._id && t.assignee === user._id))));
    return { projects: projects.map((p) => projectView(data, p)) };
  }
  if (route === "/projects" && method === "POST") {
    requireAdmin(user);
    const manager = userById(data, body.managerId);
    if (!manager || manager.company !== companyId || manager.role !== "PROJECT_MANAGER" || !manager.isActive) throw new Error("Select an active Project Manager in your company.");
    const sub = subscriptionFor(data, companyId); const plan = planList().find((p) => p.id === sub.plan);
    if (data.projects.filter((p) => p.company === companyId).length >= plan.maxProjects) throw new Error("Your current plan project limit has been reached.");
    const p = { _id: id(), company: companyId, name: body.name, description: body.description || "", manager: manager._id, status: "ACTIVE", startDate: body.startDate || null, dueDate: body.dueDate || null, createdAt: now() };
    data.projects.push(p); audit(data, user, "PROJECT_CREATED", "Project", { label: p.name }); notify(data, user, manager._id, "PROJECT_CREATED", "New project assigned", "You have been assigned to " + p.name + "."); save(data);
    return { project: projectView(data, p) };
  }
  if (parts[0] === "projects" && parts[2] === "tasks" && method === "GET") {
    const project = data.projects.find((p) => p._id === parts[1] && p.company === companyId);
    if (!project) throw new Error("Project not found.");
    const tasks = data.tasks.filter((t) => t.project === project._id && (user.role === "COMPANY_ADMIN" || project.manager === user._id || t.assignee === user._id));
    return { tasks: tasks.map((t) => taskView(data, t)) };
  }
  if (parts[0] === "projects" && parts[2] === "tasks" && method === "POST") {
    const project = data.projects.find((p) => p._id === parts[1] && p.company === companyId);
    if (!project || !(user.role === "COMPANY_ADMIN" || (user.role === "PROJECT_MANAGER" && project.manager === user._id))) throw new Error("You cannot add tasks to this project.");
    const assignee = userById(data, body.assigneeId);
    if (!assignee || assignee.company !== companyId || assignee.role !== "EMPLOYEE" || !assignee.isActive) throw new Error("Select an active employee in your company.");
    const task = { _id: id(), company: companyId, project: project._id, title: body.title, description: body.description || "", assignee: assignee._id, creator: user._id, priority: body.priority || "MEDIUM", status: "TODO", dueDate: body.dueDate || null, comments: [], attachments: [], createdAt: now() };
    data.tasks.push(task); audit(data, user, "TASK_CREATED", "Task", { label: task.title }); notify(data, user, assignee._id, "TASK_ASSIGNED", "New task assigned", "You have been assigned " + task.title + "."); save(data);
    return { task: taskView(data, task) };
  }
  if (parts[0] === "tasks" && parts[1]) {
    const task = data.tasks.find((t) => t._id === parts[1] && t.company === companyId);
    if (!task) throw new Error("Task not found.");
    if (parts[2] === "comments" && method === "POST") {
      task.comments.push({ _id: id(), author: user._id, body: body.body, createdAt: now() });
      audit(data, user, "TASK_COMMENT_ADDED", "Task", { label: task.title }); notify(data, user, task.assignee, "TASK_COMMENT", "New task comment", "A comment was added to " + task.title + "."); save(data); return { task: taskView(data, task) };
    }
    if (parts[2] === "attachments" && method === "POST") {
      task.attachments.push({ _id: id(), name: body.name || "Attachment", url: body.url, addedBy: user._id, createdAt: now() });
      audit(data, user, "TASK_ATTACHMENT_ADDED", "Task", { label: task.title }); save(data); return { task: taskView(data, task) };
    }
    if (method === "PATCH") {
      if (user.role === "EMPLOYEE" && task.assignee !== user._id) throw new Error("You can only update tasks assigned to you.");
      const oldStatus = task.status; if (body.status) task.status = body.status;
      if (body.title) task.title = body.title; if (body.description !== undefined) task.description = body.description;
      audit(data, user, "TASK_UPDATED", "Task", { label: task.title, status: task.status });
      if (oldStatus !== task.status) { notify(data, user, task.assignee, "TASK_UPDATED", "Task status updated", task.title + " is now " + task.status.replaceAll("_", " ").toLowerCase() + "."); notify(data, user, task.creator, "TASK_UPDATED", "Task updated", task.title + " was updated."); }
      save(data); return { task: taskView(data, task) };
    }
  }
  if (route === "/notifications") {
    const items = data.notifications.filter((n) => n.company === companyId && n.recipient === user._id);
    return { notifications: items.map((n) => ({ ...n, actor: person(data, n.actor) })), unreadCount: items.filter((n) => !n.readAt).length };
  }
  if (route.startsWith("/notifications/") && parts[2] === "read" && method === "PATCH") {
    const item = data.notifications.find((n) => n._id === parts[1] && n.company === companyId && n.recipient === user._id);
    if (!item) throw new Error("Notification not found."); item.readAt = now(); save(data); return { notification: item };
  }
  if (route === "/notifications/read-all" && method === "POST") {
    data.notifications.filter((n) => n.company === companyId && n.recipient === user._id && !n.readAt).forEach((n) => { n.readAt = now(); }); save(data); return { message: "All notifications marked as read." };
  }
  if (route === "/audit") {
    requireAdmin(user); const logs = data.audit.filter((l) => l.company === companyId).slice(0, Number(url.searchParams.get("limit") || 30)).map((l) => ({ ...l, actor: person(data, l.actor) }));
    return { logs };
  }
  if (route === "/billing/plans") { requireAdmin(user); return { plans: planList() }; }
  if (route === "/billing/overview") {
    requireAdmin(user); const sub = subscriptionFor(data, companyId); const invoices = data.invoices.filter((i) => i.company === companyId);
    const outstanding = invoices.filter((i) => i.status === "ISSUED");
    return { subscription: sub, plan: planList().find((p) => p.id === sub.plan), invoices, outstanding: { count: outstanding.length, total: outstanding.reduce((sum, i) => sum + i.total, 0) } };
  }
  if (route === "/billing/subscription" && method === "PUT") {
    requireAdmin(user); const plan = planList().find((p) => p.id === body.plan); if (!plan) throw new Error("Select a valid plan.");
    const sub = subscriptionFor(data, companyId); const cycle = body.billingCycle === "YEARLY" ? "YEARLY" : "MONTHLY";
    if (data.invoices.some((i) => i.company === companyId && i.status === "ISSUED") && plan.id !== "FREE") throw new Error("Please settle outstanding invoices before changing plan.");
    sub.plan = plan.id; sub.billingCycle = cycle; sub.status = "ACTIVE"; sub.currentPeriodEnd = plan.id === "FREE" ? null : new Date(Date.now() + (cycle === "YEARLY" ? 365 : 30) * 86400000).toISOString();
    if (plan.id !== "FREE") newInvoice(data, user, [{ description: plan.name + " subscription (" + cycle.toLowerCase() + ")", quantity: 1, unitPrice: cycle === "YEARLY" ? plan.yearlyPrice : plan.monthlyPrice }], 0, sub.currentPeriodEnd, "Subscription");
    audit(data, user, "SUBSCRIPTION_CHANGED", "Subscription", { label: plan.name }); save(data); return { message: "Subscription updated. Payment is not collected in this demo." };
  }
  if (route === "/billing/subscription/cancel" && method === "POST") {
    requireAdmin(user); const sub = subscriptionFor(data, companyId); sub.status = "CANCELED"; audit(data, user, "SUBSCRIPTION_CANCELED", "Subscription"); save(data); return { message: "Subscription canceled." };
  }
  if (route === "/billing/invoices" && method === "POST") {
    requireAdmin(user); if (!body.items?.length) throw new Error("Add at least one invoice item.");
    const invoice = newInvoice(data, user, body.items, body.taxPercent, body.dueDate); audit(data, user, "INVOICE_CREATED", "Invoice", { label: invoice.invoiceNumber }); save(data); return { invoice, message: "Invoice created." };
  }
  if (parts[0] === "billing" && parts[1] === "invoices" && parts[2] && parts[3]) {
    requireAdmin(user); const invoice = data.invoices.find((i) => i._id === parts[2] && i.company === companyId); if (!invoice) throw new Error("Invoice not found.");
    if (parts[3] === "mark-paid" && method === "POST") { invoice.status = "PAID"; invoice.paidAt = now(); audit(data, user, "INVOICE_PAID", "Invoice", { label: invoice.invoiceNumber }); save(data); return { message: "Payment recorded locally." }; }
    if (parts[3] === "void" && method === "POST") { invoice.status = "VOID"; audit(data, user, "INVOICE_VOIDED", "Invoice", { label: invoice.invoiceNumber }); save(data); return { message: "Invoice voided." }; }
  }
  throw new Error("This feature is not available in local demo mode: " + method + " " + route);
}

export function resetLocalDemo() {
  localStorage.removeItem(STORE_KEY);
  localStorage.removeItem(SESSION_KEY);
  window.location.reload();
}
