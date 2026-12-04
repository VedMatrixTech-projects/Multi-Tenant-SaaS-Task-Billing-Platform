import { useEffect, useState } from "react";

function when(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export default function ActivityCenter({ api, isAdmin }) {
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState("");
  const [showAudit, setShowAudit] = useState(false);

  async function refresh() {
    const result = await api("/notifications");
    setNotifications(result.notifications || []);
    setUnread(result.unreadCount || 0);
    if (isAdmin) {
      const audit = await api("/audit?limit=30");
      setLogs(audit.logs || []);
    }
  }
  useEffect(() => { refresh().catch((err) => setError(err.message)); }, []);

  async function markRead(id) {
    try { await api("/notifications/" + id + "/read", { method: "PATCH" }); await refresh(); }
    catch (err) { setError(err.message); }
  }
  async function markAll() {
    try { await api("/notifications/read-all", { method: "POST" }); await refresh(); }
    catch (err) { setError(err.message); }
  }

  return <section className="activity-center">
    <div className="activity-heading"><div><div className="eyebrow">WORKSPACE ACTIVITY</div><h2>Notifications <span className="unread-count">{unread}</span></h2><p className="muted">Updates relevant to your company account.</p></div><div className="activity-actions"><button className="button button-light" onClick={() => refresh().catch((err) => setError(err.message))}>Refresh</button>{unread > 0 && <button className="text-button" onClick={markAll}>Mark all read</button>}</div></div>
    {error && <div className="error-message">{error}</div>}
    <div className="activity-list">{notifications.length === 0 ? <p className="muted">You're all caught up. New task and workspace updates will appear here.</p> : notifications.map((item) => <article className={"activity-item " + (item.readAt ? "read" : "unread")} key={item._id}><div className="activity-dot" /><div className="activity-copy"><strong>{item.title}</strong><p>{item.message}</p><small>{item.actor?.name ? "By " + item.actor.name + " · " : ""}{when(item.createdAt)}</small></div><div className="activity-item-actions">{!item.readAt && <button className="text-button" onClick={() => markRead(item._id)}>Mark read</button>}{item.link && <a href={item.link}>Open</a>}</div></article>)}</div>
    {isAdmin && <div className="audit-panel"><button className="audit-toggle" onClick={() => setShowAudit((value) => !value)}><span><span className="eyebrow">ADMINISTRATION</span><strong>Company audit trail</strong><small>Recent actions performed in this workspace</small></span><span>{showAudit ? "−" : "+"}</span></button>{showAudit && <div className="audit-list">{logs.length === 0 ? <p className="muted">No audit events recorded yet.</p> : logs.map((log) => <article className="audit-item" key={log._id}><div><strong>{log.action.replaceAll("_", " ")}</strong><p>{log.entityType}{log.details?.label ? " · " + log.details.label : ""}</p><small>{log.actor?.name || "System"} · {when(log.createdAt)}</small></div></article>)}</div>}</div>}
  </section>;
}
