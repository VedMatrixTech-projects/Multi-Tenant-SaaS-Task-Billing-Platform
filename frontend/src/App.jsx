import { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const emptyForm = { name: "", email: "", password: "", companyName: "" };

export default function App() {
  const [mode, setMode] = useState("register");
  const [form, setForm] = useState(emptyForm);
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [workspace, setWorkspace] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers }
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Something went wrong");
    return data;
  }

  useEffect(() => {
    if (!token) return;
    request("/company/workspace").then(setWorkspace).catch(() => {
      localStorage.removeItem("token"); setToken(""); setWorkspace(null);
    });
  }, [token]);

  function update(event) { setForm({ ...form, [event.target.name]: event.target.value }); }

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const endpoint = mode === "register" ? "/auth/register" : "/auth/login";
      const payload = mode === "register" ? form : { email: form.email, password: form.password };
      const data = await request(endpoint, { method: "POST", body: JSON.stringify(payload) });
      localStorage.setItem("token", data.token);
      setToken(data.token);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function logout() {
    localStorage.removeItem("token"); setToken(""); setWorkspace(null); setForm(emptyForm);
  }

  if (token && workspace) {
    return <main className="app-shell"><header className="topbar"><div className="brand"><span className="brand-mark">T</span> TaskFlow</div><button className="button button-light" onClick={logout}>Log out</button></header>
      <section className="workspace">
        <div className="eyebrow">COMPANY WORKSPACE</div><h1>Welcome, {workspace.member.name.split(" ")[0]}.</h1>
        <p className="muted">Your company workspace is ready. This is the private home for your team.</p>
        <div className="company-card"><div className="company-icon">{workspace.company.name.charAt(0).toUpperCase()}</div><div><div className="eyebrow">YOUR ORGANIZATION</div><h2>{workspace.company.name}</h2><p className="muted">Workspace ID: {workspace.company.slug}</p></div><span className="role-pill">Company Admin</span></div>
        <div className="section-heading"><div><div className="eyebrow">PHASE 1 COMPLETE</div><h2>Workspace overview</h2></div></div>
        <div className="info-grid"><article className="info-card"><span className="card-icon">01</span><h3>Account created</h3><p>Your login is secured with a hashed password and JWT session.</p></article><article className="info-card"><span className="card-icon">02</span><h3>Company isolated</h3><p>Your account is linked to this company workspace.</p></article><article className="info-card"><span className="card-icon">03</span><h3>Ready for Phase 2</h3><p>Employee management and role permissions can be added next.</p></article></div>
        <div className="profile-panel"><div><div className="eyebrow">SIGNED IN AS</div><strong>{workspace.member.name}</strong><p className="muted">{workspace.member.email}</p></div><span className="role-pill">ADMIN</span></div>
      </section>
    </main>;
  }

  return <main className="auth-layout"><section className="hero-panel"><div className="brand brand-white"><span className="brand-mark">T</span> TaskFlow</div><div className="hero-copy"><div className="eyebrow eyebrow-light">MULTI-TENANT WORK MANAGEMENT</div><h1>One place for your team's best work.</h1><p>Manage your company workspace with a simple, secure foundation built to grow with your business.</p><div className="hero-points"><span>✓ Private company workspace</span><span>✓ Secure sign in</span><span>✓ Built for growing teams</span></div></div><div className="hero-footer">Multi-Tenant SaaS Task &amp; Billing Platform</div></section>
      <section className="form-panel"><div className="form-wrap"><div className="eyebrow">GET STARTED</div><h2>{mode === "register" ? "Create your workspace" : "Welcome back"}</h2><p className="muted">{mode === "register" ? "Set up your company account in a few steps." : "Sign in to continue to your workspace."}</p>
        <div className="tabs"><button className={mode === "register" ? "tab active" : "tab"} onClick={() => { setMode("register"); setError(""); }}>Create account</button><button className={mode === "login" ? "tab active" : "tab"} onClick={() => { setMode("login"); setError(""); }}>Sign in</button></div>
        <form onSubmit={submit}>
          {mode === "register" && <><label>Full name<input name="name" value={form.name} onChange={update} placeholder="e.g. Alex Johnson" required /></label><label>Company name<input name="companyName" value={form.companyName} onChange={update} placeholder="e.g. Acme Studio" required /></label></>}
          <label>Work email<input type="email" name="email" value={form.email} onChange={update} placeholder="you@company.com" required /></label>
          <label>Password<input type="password" name="password" value={form.password} onChange={update} placeholder="At least 8 characters" minLength={8} required /></label>
          {error && <div className="error-message" role="alert">{error}</div>}
          <button className="button button-primary submit-button" disabled={busy}>{busy ? "Please wait..." : mode === "register" ? "Create company workspace →" : "Sign in →"}</button>
        </form><p className="form-note">By continuing, you agree to use this workspace responsibly.</p></div></section>
    </main>;
}
