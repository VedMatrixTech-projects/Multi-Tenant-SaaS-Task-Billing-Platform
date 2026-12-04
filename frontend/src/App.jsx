import { useEffect, useState } from "react";
import ProjectTaskWorkspace from "./ProjectTaskWorkspace.jsx";
import BillingWorkspace from "./BillingWorkspace.jsx";
import ActivityCenter from "./ActivityCenter.jsx";

const API = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000/api" : "")).replace(/\/+$/, "");

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(Boolean(token));
  const [mode, setMode] = useState(new URLSearchParams(window.location.search).has("token") ? "accept" : "register");
  const [form, setForm] = useState({ name: "", companyName: "", email: "", password: "", role: "EMPLOYEE" });
  const [data, setData] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");

  async function api(path, options = {}) {
    if (!API) {
      throw new Error("The API server is not configured. In Netlify, set VITE_API_URL to your deployed backend URL ending in /api, then redeploy the site.");
    }
    let response;
    try {
      response = await fetch(API + path, {
        ...options,
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}), ...options.headers }
      });
    } catch {
      throw new Error("Cannot reach the API server. Check that your backend is deployed, its URL is correct, and its CORS CLIENT_URL allows this website.");
    }
    const raw = await response.text();
    let result = {};
    try { result = raw ? JSON.parse(raw) : {}; }
    catch { result = { message: "The API returned an invalid response. Check the backend deployment and API URL." }; }
    if (!response.ok) throw new Error(result.message || "Request failed (" + response.status + ")");
    return result;
  }

  async function loadDashboard(currentUser = user) {
    if (!currentUser) return;
    if (currentUser.role === "SUPER_ADMIN") {
      const result = await api("/super-admin/dashboard");
      setData(result);
    } else if (currentUser.role === "COMPANY_ADMIN") {
      const [dashboard, team] = await Promise.all([api("/company/dashboard"), api("/company/employees")]);
      setData(dashboard);
      setEmployees(team.employees);
    } else {
      const result = await api("/company/workspace");
      setData(result);
    }
  }

  useEffect(() => {
    if (!token) { setCheckingSession(false); return; }
    setCheckingSession(true);
    api("/auth/me").then(({ user: currentUser }) => {
      setUser(currentUser);
      return loadDashboard(currentUser);
    }).catch((err) => {
      logout();
      setError(err.message);
    }).finally(() => setCheckingSession(false));
  }, [token]);

  function change(event) {
    setForm((old) => ({ ...old, [event.target.name]: event.target.value }));
  }

  async function submitAuth(event) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      let result;
      if (mode === "accept") {
        result = await api("/auth/accept-invitation", { method: "POST", body: JSON.stringify({
          token: new URLSearchParams(window.location.search).get("token"),
          name: form.name, password: form.password
        }) });
      } else if (mode === "register") {
        result = await api("/auth/register", { method: "POST", body: JSON.stringify(form) });
      } else {
        result = await api("/auth/login", { method: "POST", body: JSON.stringify({ email: form.email, password: form.password }) });
      }
      localStorage.setItem("token", result.token);
      setUser(result.user);
      setToken(result.token);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function logout() {
    localStorage.removeItem("token");
    setToken(""); setUser(null); setData(null); setEmployees([]);
  }

  async function createInvitation(event) {
    event.preventDefault(); setError(""); setNotice(""); setInviteUrl("");
    try {
      const result = await api("/company/invitations", { method: "POST", body: JSON.stringify({ email: form.email, role: form.role }) });
      setInviteUrl(result.invitation.inviteUrl);
      setNotice("Invitation created. Copy the link and share it with your team member.");
      setForm((old) => ({ ...old, email: "" }));
      await loadDashboard();
    } catch (err) { setError(err.message); }
  }

  async function updateEmployee(id, patch) {
    setError(""); setNotice("");
    try {
      await api("/company/employees/" + id, { method: "PATCH", body: JSON.stringify(patch) });
      const result = await api("/company/employees");
      setEmployees(result.employees);
      await loadDashboard();
      setNotice("Employee updated successfully.");
    } catch (err) { setError(err.message); }
  }

  async function updateCompanyStatus(id, isActive) {
    try {
      await api("/super-admin/companies/" + id + "/status", { method: "PATCH", body: JSON.stringify({ isActive }) });
      await loadDashboard();
      setNotice("Company status updated.");
    } catch (err) { setError(err.message); }
  }

  if (checkingSession) return <main className="session-loading"><div className="brand"><span className="brand-mark">T</span> TaskFlow</div><p>Restoring your secure workspace…</p></main>;

  if (token && user) {
    return <main className="app-shell">
      <header className="topbar"><div className="brand"><span className="brand-mark">T</span> TaskFlow</div><div className="top-actions"><span className="role-pill">{user.role.replace("_", " ")}</span><button className="button button-light" onClick={logout}>Log out</button></div></header>
      <section className="workspace">
        {user.role !== "SUPER_ADMIN" && <ActivityCenter api={api} isAdmin={user.role === "COMPANY_ADMIN"} />}
        <div className="eyebrow">{user.role === "SUPER_ADMIN" ? "PLATFORM CONTROL CENTER" : "COMPANY WORKSPACE"}</div>
        <h1>{user.role === "SUPER_ADMIN" ? "Platform overview" : "Welcome, " + user.name.split(" ")[0] + "."}</h1>
        <p className="muted">{user.role === "SUPER_ADMIN" ? "Monitor all customer organizations from one place." : user.company?.name || "Your team workspace"}</p>
        {error && <div className="error-message">{error}</div>}
        {notice && <div className="success-message">{notice}</div>}
        {user.role === "SUPER_ADMIN" && data && <><div className="stats-grid">
          <Stat title="Total companies" value={data.stats.totalCompanies} />
          <Stat title="Total users" value={data.stats.totalUsers} />
          <Stat title="Active users" value={data.stats.activeUsers} />
        </div><div className="section-heading"><div><div className="eyebrow">TENANT MANAGEMENT</div><h2>Registered companies</h2></div></div>
        <div className="table-wrap"><table><thead><tr><th>Company</th><th>Owner</th><th>Members</th><th>Status</th><th>Action</th></tr></thead><tbody>
          {data.companies.map((company) => <tr key={company.id}><td><strong>{company.name}</strong><small>{company.slug}</small></td><td>{company.owner?.name || "—"}<small>{company.owner?.email || ""}</small></td><td>{company.members} ({company.activeMembers} active)</td><td><span className={company.isActive === false ? "status inactive" : "status"}>{company.isActive === false ? "Inactive" : "Active"}</span></td><td><button className="text-button" onClick={() => updateCompanyStatus(company.id, company.isActive === false)}>Set {company.isActive === false ? "active" : "inactive"}</button></td></tr>)}
          {data.companies.length === 0 && <tr><td colSpan="5">No companies registered yet.</td></tr>}
        </tbody></table></div></>}

        {user.role === "COMPANY_ADMIN" && data && <><div className="stats-grid">
          <Stat title="Team members" value={data.stats.totalEmployees} />
          <Stat title="Project managers" value={data.stats.managers} />
          <Stat title="Employees" value={data.stats.employees} />
          <Stat title="Pending invites" value={data.stats.pendingInvitations} />
        </div><div className="section-heading"><div><div className="eyebrow">TEAM ADMINISTRATION</div><h2>Invite a team member</h2></div></div>
        <form className="invite-form" onSubmit={createInvitation}><label>Work email<input type="email" name="email" value={form.email} onChange={change} placeholder="teammate@company.com" required /></label><label>Assign role<select name="role" value={form.role} onChange={change}><option value="EMPLOYEE">Employee</option><option value="PROJECT_MANAGER">Project Manager</option></select></label><button className="button button-primary">Create invitation</button></form>
        {inviteUrl && <div className="invite-link"><strong>Invitation link (valid for 7 days)</strong><div>{inviteUrl}</div><button className="button button-light" onClick={() => navigator.clipboard.writeText(inviteUrl)}>Copy link</button></div>}
        <div className="section-heading"><div><div className="eyebrow">YOUR ORGANIZATION</div><h2>Employees and managers</h2></div></div>
        <div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {employees.map((employee) => <tr key={employee._id}><td>{employee.name}</td><td>{employee.email}</td><td><select value={employee.role} onChange={(e) => updateEmployee(employee._id, { role: e.target.value })}><option value="EMPLOYEE">Employee</option><option value="PROJECT_MANAGER">Project Manager</option></select></td><td><span className={employee.isActive ? "status" : "status inactive"}>{employee.isActive ? "Active" : "Inactive"}</span></td><td><button className="text-button" onClick={() => updateEmployee(employee._id, { isActive: !employee.isActive })}>{employee.isActive ? "Deactivate" : "Reactivate"}</button></td></tr>)}
          {employees.length === 0 && <tr><td colSpan="5">No team members yet. Invite your first employee above.</td></tr>}
        </tbody></table></div></>}

        {user.role === "COMPANY_ADMIN" && <BillingWorkspace api={api} />}

        {user.role !== "SUPER_ADMIN" && <ProjectTaskWorkspace api={api} user={user} />}

        {(user.role === "PROJECT_MANAGER" || user.role === "EMPLOYEE") && data && <div className="welcome-card"><div className="company-icon">{(user.company?.name || "T").charAt(0)}</div><div><h2>{user.company?.name}</h2><p className="muted">You are signed in as {user.role.replace("_", " ").toLowerCase()}. Your company workspace is protected and scoped to your organization.</p></div></div>}
      </section>
    </main>;
  }

  return <main className="auth-layout">
    <section className="hero-panel"><div className="brand brand-white"><span className="brand-mark">T</span> TaskFlow</div><div className="hero-copy"><div className="eyebrow eyebrow-light">MULTI-TENANT WORK MANAGEMENT</div><h1>Bring your entire team together.</h1><p>Secure company workspaces, team roles and employee collaboration in one simple platform.</p><div className="hero-points"><span>✓ Separate company workspaces</span><span>✓ Role-based access</span><span>✓ Simple team invitations</span></div></div><div className="hero-footer">Multi-Tenant SaaS Task &amp; Billing Platform</div></section>
    <section className="form-panel"><div className="form-wrap"><div className="eyebrow">GET STARTED</div>{!API && <div className="error-message">Production API is not configured. Add VITE_API_URL in Netlify environment variables (your deployed backend URL ending in /api), then trigger a new deploy.</div>}{error && <div className="error-message">{error}</div>}<h2>{mode === "accept" ? "Join your team" : mode === "register" ? "Create your workspace" : "Welcome back"}</h2><p className="muted">{mode === "accept" ? "Finish setting up your invited employee account." : "Sign in or register your company to continue."}</p>
      {mode !== "accept" && <div className="tabs"><button className={mode === "register" ? "tab active" : "tab"} onClick={() => {setMode("register");setError("");}}>Create account</button><button className={mode === "login" ? "tab active" : "tab"} onClick={() => {setMode("login");setError("");}}>Sign in</button></div>}
      <form onSubmit={submitAuth}>
        {mode === "register" && <><label>Full name<input name="name" value={form.name} onChange={change} required placeholder="Your full name" /></label><label>Company name<input name="companyName" value={form.companyName} onChange={change} required placeholder="Your company" /></label></>}
        {mode === "accept" && <label>Your name<input name="name" value={form.name} onChange={change} required placeholder="Your full name" /></label>}
        {mode !== "accept" && <label>Work email<input type="email" name="email" value={form.email} onChange={change} required placeholder="you@company.com" /></label>}
        <label>Password<input type="password" name="password" value={form.password} onChange={change} minLength={8} required placeholder="At least 8 characters" /></label>
        {error && <div className="error-message">{error}</div>}
        <button className="button button-primary submit-button" disabled={busy}>{busy ? "Please wait..." : mode === "accept" ? "Join company workspace" : mode === "register" ? "Create workspace →" : "Sign in →"}</button>
      </form>
    </div></section>
  </main>;
}

function Stat({ title, value }) {
  return <article className="stat-card"><span>{title}</span><strong>{value}</strong></article>;
}
