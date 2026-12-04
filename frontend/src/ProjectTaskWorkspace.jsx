import { useEffect, useMemo, useState } from "react";

const columns = [
  { id: "TODO", label: "To do" },
  { id: "IN_PROGRESS", label: "In progress" },
  { id: "REVIEW", label: "Review" },
  { id: "DONE", label: "Done" }
];

export default function ProjectTaskWorkspace({ api, user }) {
  const [projects, setProjects] = useState([]);
  const [members, setMembers] = useState([]);
  const [selected, setSelected] = useState("");
  const [tasks, setTasks] = useState([]);
  const [projectForm, setProjectForm] = useState({ name: "", description: "", managerId: "", startDate: "", dueDate: "" });
  const [taskForm, setTaskForm] = useState({ title: "", description: "", assigneeId: "", priority: "MEDIUM", dueDate: "" });
  const [commentDrafts, setCommentDrafts] = useState({});
  const [attachmentDrafts, setAttachmentDrafts] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const canManageProjects = user.role === "COMPANY_ADMIN";
  const canCreateTasks = user.role === "COMPANY_ADMIN" || user.role === "PROJECT_MANAGER";

  async function loadProjects() {
    const result = await api("/projects");
    setProjects(result.projects);
    if (result.projects.length && !result.projects.some((p) => p._id === selected)) setSelected(result.projects[0]._id);
    if (!result.projects.length) { setSelected(""); setTasks([]); }
  }
  async function loadTasks(projectId = selected) {
    if (!projectId) return;
    const result = await api("/projects/" + projectId + "/tasks");
    setTasks(result.tasks);
  }
  useEffect(() => {
    loadProjects().catch((e) => setError(e.message));
    if (canCreateTasks) api("/team-members").then((r) => setMembers(r.members)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { if (selected) loadTasks(selected).catch((e) => setError(e.message)); }, [selected]);

  const counts = useMemo(() => columns.map((c) => ({ ...c, count: tasks.filter((t) => t.status === c.id).length })), [tasks]);
  async function createProject(e) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const r = await api("/projects", { method: "POST", body: JSON.stringify(projectForm) });
      setProjectForm({ name: "", description: "", managerId: "", startDate: "", dueDate: "" });
      await loadProjects(); setSelected(r.project._id); setNotice("Project created.");
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function createTask(e) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await api("/projects/" + selected + "/tasks", { method: "POST", body: JSON.stringify(taskForm) });
      setTaskForm({ title: "", description: "", assigneeId: "", priority: "MEDIUM", dueDate: "" });
      await loadTasks(); await loadProjects(); setNotice("Task created and assigned.");
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function updateStatus(taskId, status) {
    try { await api("/tasks/" + taskId, { method: "PATCH", body: JSON.stringify({ status }) }); await loadTasks(); await loadProjects(); }
    catch (e) { setError(e.message); }
  }
  async function addAttachment(taskId) {\n    const url = (attachmentDrafts[taskId] || "").trim();\n    if (!url) return;\n    try {\n      await api("/tasks/" + taskId + "/attachments", { method: "POST", body: JSON.stringify({ name: url.split("/").pop().slice(0, 120) || "Attachment", url }) });\n      setAttachmentDrafts((old) => ({ ...old, [taskId]: "" })); await loadTasks();\n    } catch (e) { setError(e.message); }\n  }\n\n  async function addComment(taskId) {
    const body = (commentDrafts[taskId] || "").trim();
    if (!body) return;
    try {
      await api("/tasks/" + taskId + "/comments", { method: "POST", body: JSON.stringify({ body }) });
      setCommentDrafts((old) => ({ ...old, [taskId]: "" })); await loadTasks();
    } catch (e) { setError(e.message); }
  }

  return <section className="task-workspace">
    <div className="section-heading"><div><div className="eyebrow">DELIVERY WORKSPACE</div><h2>Projects &amp; tasks</h2><p className="muted">Plan projects, assign work and track progress across your team.</p></div></div>
    {error && <div className="error-message">{error}</div>}{notice && <div className="success-message">{notice}</div>}
    {canManageProjects && <form className="project-create-form" onSubmit={createProject}>
      <h3>Create a project</h3>
      <label>Project name<input value={projectForm.name} onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })} placeholder="Website redesign" required maxLength={120}/></label>
      <label>Description<input value={projectForm.description} onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })} placeholder="What should this project achieve?"/></label>
      <label>Project Manager<select value={projectForm.managerId} onChange={(e) => setProjectForm({ ...projectForm, managerId: e.target.value })} required><option value="">Select a manager</option>{members.filter((m) => m.role === "PROJECT_MANAGER").map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}</select></label>
      <div className="date-fields"><label>Start date<input type="date" value={projectForm.startDate} onChange={(e) => setProjectForm({ ...projectForm, startDate: e.target.value })}/></label><label>Due date<input type="date" value={projectForm.dueDate} onChange={(e) => setProjectForm({ ...projectForm, dueDate: e.target.value })}/></label></div>
      <button className="button button-primary" disabled={busy || !members.some((m) => m.role === "PROJECT_MANAGER")}>{busy ? "Saving..." : "Create project"}</button>
      {!members.some((m) => m.role === "PROJECT_MANAGER") && <small className="muted">Invite or promote a Project Manager before creating a project.</small>}
    </form>}
    <div className="project-grid">
      <aside className="project-list"><h3>Your projects</h3>{projects.map((p) => <button key={p._id} className={selected === p._id ? "project-choice selected" : "project-choice"} onClick={() => setSelected(p._id)}><strong>{p.name}</strong><small>{p.manager?.name || "Project Manager"} · {p.status.replace("_", " ")}</small><span>{Object.values(p.taskCounts || {}).reduce((a, b) => a + b, 0)} tasks</span></button>)}{!projects.length && <p className="muted">No projects yet. Company Admins can create the first project.</p>}</aside>
      <div className="project-detail">
        {selected && <>{projects.find((p) => p._id === selected) && <div className="project-summary"><div><h3>{projects.find((p) => p._id === selected).name}</h3><p className="muted">{projects.find((p) => p._id === selected).description || "Project task board"}</p></div><span className="status">{projects.find((p) => p._id === selected).manager?.name || "Manager"}</span></div>}
        {canCreateTasks && <form className="task-create-form" onSubmit={createTask}><h3>Add a task</h3><label>Task title<input value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} required placeholder="Prepare project requirements"/></label><label>Description<input value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} placeholder="Task details"/></label><div className="task-fields"><label>Assign to<select value={taskForm.assigneeId} onChange={(e) => setTaskForm({ ...taskForm, assigneeId: e.target.value })} required><option value="">Select employee</option>{members.filter((m) => m.role === "EMPLOYEE").map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}</select></label><label>Priority<select value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="URGENT">Urgent</option></select></label><label>Deadline<input type="date" value={taskForm.dueDate} onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}/></label></div><button className="button button-primary" disabled={busy || !members.some((m) => m.role === "EMPLOYEE")}>Create task</button></form>}
        <div className="board-heading"><h3>Task board</h3><span>{tasks.length} tasks</span></div>
        <div className="kanban-board">{counts.map((column) => <div className="kanban-column" key={column.id}><div className="kanban-title"><strong>{column.label}</strong><span>{column.count}</span></div>{tasks.filter((t) => t.status === column.id).map((task) => <article className="task-card" key={task._id}><div className="task-card-top"><span className={"priority priority-" + task.priority.toLowerCase()}>{task.priority}</span><small>{task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "No deadline"}</small></div><h4>{task.title}</h4><p>{task.description}</p><div className="task-assignee">Assigned to <strong>{task.assignee?.name || "Team member"}</strong></div><label className="task-status-label">Status<select value={task.status} onChange={(e) => updateStatus(task._id, e.target.value)}><option value="TODO">To do</option><option value="IN_PROGRESS">In progress</option><option value="REVIEW">Review</option><option value="DONE">Done</option></select></label><div className="task-comments"><strong>Attachments ({task.attachments?.length || 0})</strong>{task.attachments?.map((a) => <p key={a._id}><a href={a.url} target="_blank" rel="noreferrer">{a.name}</a></p>)}<div className="comment-entry"><input type="url" value={attachmentDrafts[task._id] || ""} onChange={(e) => setAttachmentDrafts((old) => ({ ...old, [task._id]: e.target.value }))} placeholder="Paste attachment URL..."/><button type="button" className="text-button" onClick={() => addAttachment(task._id)}>Add</button></div><strong>Comments ({task.comments?.length || 0})</strong>{task.comments?.map((c) => <p key={c._id}><b>{c.author?.name || "Member"}:</b> {c.body}</p>)}<div className="comment-entry"><input value={commentDrafts[task._id] || ""} onChange={(e) => setCommentDrafts((old) => ({ ...old, [task._id]: e.target.value }))} placeholder="Add a comment..." maxLength={2000}/><button type="button" className="text-button" onClick={() => addComment(task._id)}>Send</button></div></div></article>)}{!tasks.some((t) => t.status === column.id) && <p className="empty-column">No tasks</p>}</div>)}</div>
        </>}
        {!selected && <div className="empty-project"><h3>No project selected</h3><p className="muted">When a project is assigned to you, it will appear here.</p></div>}
      </div>
    </div>
  </section>;
}
