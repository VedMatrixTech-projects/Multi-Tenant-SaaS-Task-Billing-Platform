import { useEffect, useState } from "react";

const money = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value || 0);
const date = (value) => value ? new Date(value).toLocaleDateString("en-IN") : "—";

export default function BillingWorkspace({ api }) {
  const [plans, setPlans] = useState([]);
  const [overview, setOverview] = useState(null);
  const [cycle, setCycle] = useState("MONTHLY");
  const [item, setItem] = useState({ description: "", quantity: 1, unitPrice: "" });
  const [tax, setTax] = useState(0);
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refresh() {
    const [planResult, billing] = await Promise.all([api("/billing/plans"), api("/billing/overview")]);
    setPlans(planResult.plans);
    setOverview(billing);
  }
  useEffect(() => { refresh().catch((err) => setError(err.message)); }, []);

  async function run(action) {
    setBusy(true); setError(""); setNotice("");
    try { const result = await action(); setNotice(result.message || "Billing details updated."); await refresh(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function choosePlan(plan) {
    if (!window.confirm("Select the " + plan.name + " plan? Paid plans create an invoice; no online payment will be taken.")) return;
    run(() => api("/billing/subscription", { method: "PUT", body: JSON.stringify({ plan: plan.id, billingCycle: cycle }) }));
  }

  function createInvoice(event) {
    event.preventDefault();
    run(() => api("/billing/invoices", { method: "POST", body: JSON.stringify({ items: [item], taxPercent: Number(tax), dueDate: dueDate || undefined }) }));
  }

  if (!overview) return <section className="billing-workspace"><h2>Billing &amp; subscription</h2><p className="muted">Loading billing details…</p>{error && <div className="error-message">{error}</div>}</section>;

  return <section className="billing-workspace">
    <div className="section-heading"><div><div className="eyebrow">SUBSCRIPTION &amp; INVOICING</div><h2>Billing and plans</h2><p className="muted">Manage your company subscription and billing documents.</p></div></div>
    {error && <div className="error-message">{error}</div>}{notice && <div className="success-message">{notice}</div>}
    <div className="billing-current"><div><span className="eyebrow">CURRENT PLAN</span><h3>{overview.plan?.name || overview.subscription.plan}</h3><p className="muted">Status: <strong>{overview.subscription.status.replace("_", " ")}</strong> · Renews / ends {date(overview.subscription.currentPeriodEnd)}</p></div><div className="billing-due"><span>Outstanding invoices</span><strong>{money(overview.outstanding.total)}</strong><small>{overview.outstanding.count} unpaid invoice(s)</small></div></div>
    <div className="billing-controls"><h3>Available plans</h3><label>Billing cycle<select value={cycle} onChange={(e) => setCycle(e.target.value)}><option value="MONTHLY">Monthly</option><option value="YEARLY">Yearly (discounted)</option></select></label>{overview.subscription.status !== "CANCELED" && <button className="button button-light" disabled={busy} onClick={() => { if (window.confirm("Cancel this subscription? This only updates the platform record.")) run(() => api("/billing/subscription/cancel", { method: "POST" })); }}>Cancel subscription</button>}</div>
    <div className="plan-grid">{plans.map((plan) => <article className={"plan-card " + (overview.subscription.plan === plan.id ? "plan-current" : "")} key={plan.id}><div className="plan-card-top"><h3>{plan.name}</h3>{overview.subscription.plan === plan.id && <span className="status">Current</span>}</div><strong className="plan-price">{money(cycle === "YEARLY" ? plan.yearlyPrice : plan.monthlyPrice)}<small> / {cycle === "YEARLY" ? "year" : "month"}</small></strong><p className="muted">{plan.maxMembers} team members · {plan.maxProjects} projects</p><ul>{plan.features.map((feature) => <li key={feature}>{feature}</li>)}</ul><button className="button button-primary" disabled={busy || overview.subscription.plan === plan.id} onClick={() => choosePlan(plan)}>{overview.subscription.plan === plan.id ? "Current plan" : "Select plan"}</button></article>)}</div>
    <div className="billing-lower">
      <div className="billing-panel"><h3>Create an invoice</h3><form onSubmit={createInvoice}><label>Description<input value={item.description} onChange={(e) => setItem({ ...item, description: e.target.value })} required maxLength="200" placeholder="Consulting services" /></label><div className="invoice-input-grid"><label>Quantity<input type="number" min="1" max="10000" step="1" value={item.quantity} onChange={(e) => setItem({ ...item, quantity: e.target.value })} required /></label><label>Unit price (₹)<input type="number" min="0" step="0.01" value={item.unitPrice} onChange={(e) => setItem({ ...item, unitPrice: e.target.value })} required /></label></div><div className="invoice-input-grid"><label>Tax (%)<input type="number" min="0" max="100" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} /></label><label>Due date<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></label></div><button className="button button-primary" disabled={busy}>Create invoice</button></form></div>
      <div className="billing-panel"><h3>Invoice history</h3>{overview.invoices.length === 0 ? <p className="muted">No invoices yet.</p> : <div className="invoice-list">{overview.invoices.map((invoice) => <article className="invoice-row" key={invoice._id}><div><strong>{invoice.invoiceNumber}</strong><small>{date(invoice.issuedAt)} · Due {date(invoice.dueDate)}</small><span className={"invoice-status " + invoice.status.toLowerCase()}>{invoice.status}</span></div><div className="invoice-actions"><strong>{money(invoice.total)}</strong>{invoice.status === "ISSUED" && <><button className="text-button" disabled={busy} onClick={() => { if (window.confirm("Confirm that payment has actually been received?")) run(() => api("/billing/invoices/" + invoice._id + "/mark-paid", { method: "POST" })); }}>Record payment</button><button className="text-button" disabled={busy} onClick={() => { if (window.confirm("Void this invoice?")) run(() => api("/billing/invoices/" + invoice._id + "/void", { method: "POST" })); }}>Void invoice</button></>}</div></article>)}</div>}</div>
    </div>
    <p className="billing-disclaimer">Billing is currently an internal record-keeping workflow. No payment gateway, automatic collection, tax filing, or automatic recurring renewal is connected. Only record a payment after confirming receipt through your external payment method.</p>
  </section>;
}
