import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import logo from "./img/logo.png";

/* ---------- Utilitaires ---------- */
async function api(path = "", method = "GET", body) {
  const res = await fetch("/api/tasks" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let message = "";
    try { message = (await res.json()).error; } catch { /* réponse non JSON */ }
    throw new Error(message || "Erreur serveur");
  }
  return res.status === 204 ? null : res.json();
}

async function readApiJSON(response, endpoint) {
  const type=response.headers.get("content-type")||"";
  if(!type.includes("application/json")) throw new Error(`L’API ${endpoint} a répondu en HTML au lieu de JSON. Arrêtez puis relancez npm run dev pour charger les routes à jour.`);
  const data=await response.json();
  if(!response.ok) throw new Error(data.error||`Erreur API ${response.status}.`);
  return data;
}

const pad = n => String(n).padStart(2, "0");
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => toISO(new Date());
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return toISO(d); };
const formatTaskDate = value => {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(String(value).replace(" ", "T"));
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("fr-FR");
};
const dayDiff = iso => {
  const [y, m, d] = iso.split("-").map(Number);
  const now = new Date();
  return Math.round((new Date(y, m - 1, d) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
};

// Texte et état d'une échéance : « Demain », « En retard de 3 j », …
function dueInfo(due, done) {
  if (!due) return null;
  const n = dayDiff(due);
  const [y, m, d] = due.split("-").map(Number);
  const date = new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: n < -300 || n > 300 ? "numeric" : undefined });
  let text, tone = "";
  if (n === 0) { text = "Aujourd'hui"; tone = "soon"; }
  else if (n === 1) { text = "Demain"; tone = "soon"; }
  else if (n === -1) { text = "En retard · hier"; tone = "late"; }
  else if (n < 0) { text = `En retard de ${-n} j`; tone = "late"; }
  else if (n < 7) text = `Dans ${n} j · ${date}`;
  else text = date;
  return { text, tone: done ? "" : tone };
}

const PRIORITY_RANK = { haute: 0, normale: 1, basse: 2 };
const SORTS = {
  recent: { label: "Plus récentes", fn: () => 0 }, // l'ordre du serveur : récentes en premier
  due: { label: "Échéance", fn: (a, b) => (a.due || "9999") < (b.due || "9999") ? -1 : (a.due || "9999") > (b.due || "9999") ? 1 : 0 },
  priority: { label: "Priorité", fn: (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] },
  title: { label: "Titre (A–Z)", fn: (a, b) => a.title.localeCompare(b.title, "fr") },
};

function usePref(key, initial) {
  const [value, setValue] = useState(() => {
    try { return JSON.parse(localStorage.getItem("mes-taches." + key)) ?? initial; } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem("mes-taches." + key, JSON.stringify(value)); } catch { /* stockage indisponible */ } }, [key, value]);
  return [value, setValue];
}

/* ---------- Icônes ---------- */
const Icon = ({ children }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const IconEdit = () => <Icon><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></Icon>;
const IconTrash = () => <Icon><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v5M14 11v5" /></Icon>;
const IconPlus = () => <Icon><path d="M12 5v14M5 12h14" /></Icon>;
const IconSun = () => <Icon><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Icon>;
const IconMoon = () => <Icon><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></Icon>;
const IconDownload = () => <Icon><path d="M12 3v12M7 10l5 5 5-5M4 21h16" /></Icon>;
const IconUpload = () => <Icon><path d="M12 21V9M7 14l5-5 5 5M4 3h16" /></Icon>;
const IconNote = () => <Icon><path d="M5 3h14v18l-4-3H5Z" /><path d="M9 8h6M9 12h4" /></Icon>;

/* ---------- Fenêtre de modification ---------- */
function TaskDialog({ task, categories = [], adminMode = false, teams = [], projects = [], members = [], onSave, onClose, onDelete }) {
  const ref = useRef(null);
  const [form, setForm] = useState(task);
  const [saving, setSaving] = useState(false);
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));

  useEffect(() => { ref.current?.showModal(); }, []);

  async function submit(e) {
    e.preventDefault();
    if (!form.title.trim() || saving) return;
    setSaving(true);
    const ok = await onSave(form);
    if (!ok) setSaving(false);
  }

  return (
    <dialog ref={ref} onClose={onClose} onClick={e => e.target === ref.current && ref.current.close()} aria-labelledby="dlg-title">
      <form className="dialog-form" onSubmit={submit}>
        <h2 id="dlg-title">Modifier la tâche</h2>
        <label>Titre
          <input autoFocus required maxLength="200" value={form.title} onChange={set("title")} />
        </label>
        <div className="grid2">
          <label>Projet
            <input list="projects" maxLength="50" value={form.project} onChange={set("project")} placeholder="Aucun" />
          </label>
          <label>Priorité
            <select value={form.priority} onChange={set("priority")}>
              <option value="basse">Basse</option><option value="normale">Normale</option><option value="haute">Haute</option>
            </select>
          </label>
        </div>
        <label>Échéance
          <div className="date-row">
            <input type="date" value={form.due} onChange={set("due")} />
            <button type="button" className="ghost" onClick={() => setForm({ ...form, due: today() })}>Aujourd'hui</button>
            <button type="button" className="ghost" onClick={() => setForm({ ...form, due: addDays(1) })}>Demain</button>
            <button type="button" className="ghost" onClick={() => setForm({ ...form, due: addDays(7) })}>+1 semaine</button>
            {form.due && <button type="button" className="ghost" onClick={() => setForm({ ...form, due: "" })}>Effacer</button>}
          </div>
        </label>
        <label>Statut
          <select value={form.status || (form.done ? "done" : "todo")} onChange={set("status")}>
            <option value="todo">A faire</option><option value="in_progress">En cours</option><option value="done">Terminee</option>
          </select>
        </label>
        {categories.length > 0 && <label>Categorie
          <select value={form.categoryId || ""} onChange={set("categoryId")}>
            <option value="">Sans categorie</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>}
        {adminMode && <section className="task-relations" aria-label="Affectation de la tâche"><h3>Équipe et affectation</h3><label>Équipe
          <select value={form.teamId || ""} onChange={e=>setForm(f=>({...f,teamId:e.target.value||null,projectId:null,assigneeId:null}))}><option value="">Tâche personnelle</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>
        </label><label>Projet lié
          <select value={form.projectId || ""} disabled={!form.teamId} onChange={e=>{const p=projects.find(item=>item.id===e.target.value);setForm(f=>({...f,projectId:e.target.value||null,project:p?.name||f.project}));}}><option value="">Aucun projet lié</option>{projects.filter(p=>p.teamId===form.teamId).map(p=><option key={p.id} value={p.id}>{p.name}{p.archived?" (archivé)":""}</option>)}</select>
        </label><label>Assignée à
          <select value={form.assigneeId || ""} disabled={!form.teamId} onChange={set("assigneeId")}><option value="">Non assignée</option>{members.filter(m=>m.teamId===form.teamId).map(m=><option key={m.userId} value={m.userId}>{m.name}</option>)}</select>
        </label></section>}
        <label>Description
          <textarea rows="3" maxLength="5000" value={form.description || ""} onChange={set("description")} placeholder="Contexte et résultat attendu…" />
        </label>
        <label>Notes
          <textarea rows="4" maxLength="2000" value={form.notes} onChange={set("notes")} placeholder="Détails, liens, étapes…" />
        </label>
        <div className="task-audit"><span>Creee le <strong>{formatTaskDate(task.createdAt)}</strong></span><span>Terminee le <strong>{form.status === "done" ? (task.completedAt ? formatTaskDate(task.completedAt) : "a l’enregistrement") : "Non terminee"}</strong></span><small>La date de fin est mise a jour automatiquement au changement de statut.</small></div>
        <div className="dialog-actions">
          <button type="button" className="danger" onClick={() => onDelete(task)}>Supprimer</button>
          <span className="spacer" />
          <button type="button" onClick={() => ref.current.close()}>Annuler</button>
          <button className="primary" disabled={saving || !form.title.trim()}>Enregistrer</button>
        </div>
      </form>
    </dialog>
  );
}

function AdminTasksPanel() {
  const [tasks,setTasks]=useState([]),[teams,setTeams]=useState([]),[projects,setProjects]=useState([]),[members,setMembers]=useState([]),[categories,setCategories]=useState([]);
  const [edit,setEdit]=useState(null),[query,setQuery]=useState(""),[error,setError]=useState("");
  const load=useCallback(async(search="")=>{try{const [a,b]=await Promise.all([fetch("/api/admin/tasks?search="+encodeURIComponent(search)),fetch("/api/admin/categories")]);const data=await a.json();if(!a.ok)throw new Error(data.error||"Chargement des tâches impossible.");setTasks(data.tasks||[]);setTeams(data.teams||[]);setProjects(data.projects||[]);setMembers(data.members||[]);if(b.ok)setCategories(await b.json());setError("");}catch(e){setError(e.message);}},[]);
  useEffect(()=>{load();},[load]);
  async function save(task){try{const r=await fetch("/api/admin/tasks/"+task.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(task)});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||"Modification impossible.");setEdit(null);await load(query);return true;}catch(e){setError(e.message);return false;}}
  async function remove(task){if(!window.confirm(`Supprimer définitivement « ${task.title} » ?`))return;try{const r=await fetch("/api/admin/tasks/"+task.id,{method:"DELETE"});if(!r.ok)throw new Error("Suppression impossible.");setEdit(null);await load(query);}catch(e){setError(e.message);}}
  return <section className="workspace-panel admin-tasks-panel"><div className="workspace-title"><div><p className="eyebrow">GESTION GLOBALE</p><h2>Liste des tâches</h2></div><span>{tasks.length} tâche{tasks.length===1?"":"s"}</span></div><form className="admin-search" onSubmit={e=>{e.preventDefault();load(query);}}><input aria-label="Rechercher une tâche" placeholder="Titre, description, projet ou propriétaire" value={query} onChange={e=>setQuery(e.target.value)}/><button>Rechercher</button></form>{error&&<p className="error" role="alert">{error}</p>}{tasks.length?<div className="admin-task-list">{tasks.map(t=><article key={t.id}><div className="admin-task-main"><strong>{t.title}</strong>{t.description&&<p>{t.description}</p>}<small>Propriétaire : {t.ownerName} · {t.ownerEmail}</small></div><div className="admin-task-meta"><span className={`admin-task-status ${t.status}`}>{t.status==="done"?"Terminée":t.status==="in_progress"?"En cours":"À faire"}</span><span>{t.projectName||t.project||"Sans projet"}</span><span>{categories.find(c=>c.id===t.categoryId)?.name||"Sans catégorie"}</span><span>{t.teamName?`${t.teamName}${t.assigneeName?` · ${t.assigneeName}`:" · Non assignée"}`:"Tâche personnelle"}</span></div><div className="admin-task-actions"><button onClick={()=>setEdit(t)}>Modifier</button><button className="danger" onClick={()=>remove(t)}>Supprimer</button></div></article>)}</div>:!error&&<div className="empty"><p>{query?"Aucune tâche ne correspond à cette recherche.":"Aucune tâche enregistrée."}</p></div>}{edit&&<TaskDialog key={edit.id} task={edit} categories={categories.filter(c=>c.ownerId===edit.userId)} adminMode teams={teams} projects={projects} members={members} onSave={save} onDelete={remove} onClose={()=>setEdit(null)}/>}</section>;
}

function AdminPanel({ currentUser }) {
  const [summary,setSummary]=useState(null),[users,setUsers]=useState([]),[categories,setCategories]=useState([]),[query,setQuery]=useState("");
  const load=useCallback(async(search="")=>{const [a,b,c]=await Promise.all([fetch("/api/analytics/platform"),fetch("/api/admin/users?search="+encodeURIComponent(search)),fetch("/api/admin/categories")]);if(a.ok)setSummary(await a.json());if(b.ok)setUsers(await b.json());if(c.ok)setCategories(await c.json());},[]);
  useEffect(()=>{load();},[load]);
  async function update(id,body){const r=await fetch("/api/admin/users/"+id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(r.ok)await load(query);}
  return <section className="workspace-panel admin-panel"><div className="workspace-title"><div><p className="eyebrow">ADMINISTRATION</p><h2>Vue plateforme</h2></div></div>{summary&&<div className="admin-metrics"><span><b>{summary.users?.total||0}</b> comptes</span><span><b>{summary.teams||0}</b> équipes</span><span><b>{summary.tasks?.total||0}</b> tâches</span><span><b>{summary.tasks?.overdue||0}</b> en retard</span></div>}<form className="admin-search" onSubmit={e=>{e.preventDefault();load(query);}}><input aria-label="Rechercher un compte" placeholder="Nom ou adresse e-mail" value={query} onChange={e=>setQuery(e.target.value)}/><button>Rechercher</button></form><div className="admin-users">{users.map(u=><article key={u.id}><div><strong>{u.name}</strong><span>{u.email}</span></div><select aria-label={`Rôle de ${u.name}`} value={u.role} disabled={u.id===currentUser.id} onChange={e=>update(u.id,{role:e.target.value})}><option value="user">Utilisateur</option><option value="admin">Administrateur</option></select><button disabled={u.id===currentUser.id} onClick={()=>update(u.id,{active:!u.active})}>{u.active?"Désactiver":"Réactiver"}</button></article>)}</div><p className="admin-foot">{categories.length} catégorie{categories.length===1?"":"s"} personnelle{categories.length===1?"":"s"} sur la plateforme.</p></section>;
}

/* ---------- Application ---------- */
export default function App() {
  const [teams, setTeams] = useState([]);
  const [teamProjects,setTeamProjects]=useState({});
  const [categories, setCategories] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [teamName, setTeamName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [categoryName,setCategoryName]=useState("");
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState("login");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState("all"); // all | today | week | late
  const [workspaceView,setWorkspaceView]=useState("dashboard");
  const [project, setProject] = useState(null);
  const [status, setStatus] = usePref("status", "todo");
  const [sort, setSort] = usePref("sort", "recent");
  const [theme, setTheme] = usePref("theme", "auto");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState({ title: "", description: "", project: "", priority: "normale", due: "", categoryId:"" });
  const [error, setError] = useState("");
  const [edit, setEdit] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef();
  const titleRef = useRef(), searchRef = useRef(), importRef = useRef();

  useEffect(() => {
    const root = document.documentElement;
    theme === "auto" ? root.removeAttribute("data-theme") : root.setAttribute("data-theme", theme);
  }, [theme]);

  const notify = useCallback((message, undo) => {
    clearTimeout(toastTimer.current);
    setToast({ message, undo });
    toastTimer.current = setTimeout(() => setToast(null), undo ? 8000 : 3500);
  }, []);

  const reload = useCallback(async () => { const [taskData,dashboardData]=await Promise.all([api(),fetch("/api/dashboard").then(r=>readApiJSON(r,"/api/dashboard"))]);setTasks(taskData);setDashboard(dashboardData);setLoaded(true); }, []);
  const run = useCallback(async action => {
    try { const r = await action(); await reload(); setError(""); return r ?? true; }
    catch (e) { setError(e.message === "Failed to fetch" || e.message === "Erreur serveur" ? "Action impossible. Vérifiez que le serveur est démarré." : e.message); return false; }
  }, [reload]);
  const loadWorkspace = useCallback(async () => { const [taskData, teamData, categoryData, dashboardData] = await Promise.all([api(), fetch("/api/teams").then(r=>readApiJSON(r,"/api/teams")), fetch("/api/categories").then(r=>readApiJSON(r,"/api/categories")), fetch("/api/dashboard").then(r=>readApiJSON(r,"/api/dashboard"))]); const pairs=await Promise.all(teamData.map(async t=>[t.id,await fetch(`/api/teams/${t.id}/projects`).then(r=>readApiJSON(r,`/api/teams/${t.id}/projects`))]));setTeamProjects(Object.fromEntries(pairs));setTasks(taskData); setTeams(teamData); setCategories(categoryData); setDashboard(dashboardData); }, []);
  useEffect(() => { fetch("/api/auth/me").then(r => r.ok ? r.json() : null).then(async d => { if (d?.user) { setUser(d.user); try { await loadWorkspace(); } catch (e) { setError(e.message); } } }).catch(() => {}).finally(() => { setLoaded(true); setAuthLoading(false); }); }, [loadWorkspace]);
  useEffect(() => { if(!user)return;const stream=new EventSource("/api/events");const refresh=()=>loadWorkspace().catch(()=>{});["task:created","task:updated","task:assigned","member:joined","member:removed"].forEach(name=>stream.addEventListener(name,refresh));return()=>stream.close(); },[user?.id,loadWorkspace]);
  async function submitAuth(e) { e.preventDefault(); setAuthBusy(true); setAuthError(""); const form = new FormData(e.currentTarget); try { const response = await fetch(`/api/auth/${authMode === "login" ? "login" : "register"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(form)) }); const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || `Serveur indisponible (${response.status}). Vérifiez la configuration MySQL.`); setUser(data.user); await loadWorkspace(); } catch (e) { setAuthError(e.message === "Failed to fetch" ? "Serveur inaccessible. Vérifiez la configuration MySQL et relancez npm run dev." : e.message); } finally { setAuthBusy(false); } }
  async function logout() { await fetch("/api/auth/logout", { method: "POST" }); setUser(null); setTasks([]); setTeams([]); setCategories([]); }
  async function createTeam(e) { e.preventDefault(); try { const r=await fetch("/api/teams",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:teamName})});const d=await r.json();if(!r.ok)throw new Error(d.error);setTeamName("");await loadWorkspace();notify(`Équipe créée · code ${d.code}`);}catch(e){setError(e.message);} }
  async function joinTeam(e) { e.preventDefault();try{const r=await fetch("/api/teams/join",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:joinCode})});const d=await r.json();if(!r.ok)throw new Error(d.error);setJoinCode("");await loadWorkspace();notify(`Vous avez rejoint ${d.name}.`);}catch(e){setError(e.message);} }
  async function createCategory(e){e.preventDefault();try{const r=await fetch("/api/categories",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:categoryName})});const d=await r.json();if(!r.ok)throw new Error(d.error);setCategoryName("");await loadWorkspace();}catch(e){setError(e.message);}}
  async function deleteCategory(id){try{const r=await fetch(`/api/categories/${id}`,{method:"DELETE"});if(!r.ok)throw new Error("Suppression impossible.");await loadWorkspace();}catch(e){setError(e.message);}}
  async function createProject(teamId,e){e.preventDefault();const name=String(new FormData(e.currentTarget).get("name")||"").trim();if(!name)return;try{const r=await fetch(`/api/teams/${teamId}/projects`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name})});const d=await r.json();if(!r.ok)throw new Error(d.error);await loadWorkspace();}catch(e){setError(e.message);}}

  // Raccourcis : N = nouvelle tâche, / = recherche
  useEffect(() => {
    const onKey = e => {
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector("dialog[open]")) return;
      if (e.key === "n") { e.preventDefault(); titleRef.current?.focus(); }
      if (e.key === "/") { e.preventDefault(); searchRef.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* Données dérivées */
  const open = tasks.filter(t => !t.done);
  const isLate = t => !t.done && t.due && t.due < today();
  const inView = {
    all: () => true,
    today: t => t.due === today(),
    week: t => t.due && t.due >= today() && t.due <= addDays(7),
    late: isLate,
  };
  const projects = useMemo(() => [...new Set(tasks.map(t => t.project).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")), [tasks]);
  const teamProjectList = teams.flatMap(team => (teamProjects[team.id] || []).map(item => ({ ...item, teamName: team.name })));
  const views = [
    ["all", "Toutes les tâches", open.length],
    ["today", "Aujourd'hui", open.filter(inView.today).length],
    ["week", "7 prochains jours", open.filter(inView.week).length],
    ["late", "En retard", open.filter(isLate).length],
  ];
  const doneCount = tasks.length - open.length;
  const todoCount = open.filter(t => (t.status || "todo") === "todo").length;
  const inProgressCount = open.filter(t => t.status === "in_progress").length;
  const overdueCount = open.filter(isLate).length;
  const progress = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;
  const overdueTasks = open.filter(isLate).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 3);
  const upcomingTasks = open.filter(t => t.due && t.due >= today() && t.due <= addDays(7)).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 3);

  const shown = tasks
    .filter(t =>
      inView[view](t) &&
      (project === null || t.project === project) &&
      (status === "all" || (status === "in_progress" ? t.status === "in_progress" : t.done === (status === "done"))) &&
      `${t.title} ${t.description} ${t.notes} ${t.project}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (a.done - b.done) || SORTS[sort].fn(a, b));

  /* Actions */
  const field = key => ({ value: draft[key], onChange: e => setDraft({ ...draft, [key]: e.target.value }) });

  async function add(e) {
    e.preventDefault();
    if (!draft.title.trim()) return;
    const endpoint=draft.categoryId?"/personal":"";
    if (await run(() => api(endpoint, "POST", draft))) {
      setDraft({ ...draft, title: "", description: "", due: "" });
      titleRef.current?.focus();
    }
  }
  const toggle = t => run(() => api("/" + t.id + "/status", "PATCH", { status: t.done ? "todo" : "done" }));

  async function saveEdit(form) {
    const ok = await run(() => api("/" + form.id, "PATCH", form));
    if (ok) setEdit(null);
    return ok;
  }

  async function remove(task) {
    const index = tasks.findIndex(t => t.id === task.id);
    setEdit(null);
    if (await run(() => api("/" + task.id, "DELETE")))
      notify("Tâche supprimée.", () => run(() => api("/restore", "POST", { ...task, index })));
  }

  async function clearDone() {
    const removed = tasks.filter(t => t.done);
    if (!removed.length) return;
    if (await run(() => api("?done=true", "DELETE")))
      notify(`${removed.length} tâche${removed.length > 1 ? "s" : ""} terminée${removed.length > 1 ? "s" : ""} supprimée${removed.length > 1 ? "s" : ""}.`,
        () => run(() => api("/import", "POST", { tasks: removed })));
  }

  function exportTasks() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `mes-taches-${today()}.json` });
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importTasks(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const r = await run(() => api("/import", "POST", { tasks: Array.isArray(data) ? data : data.tasks, mode: "merge" }));
      if (r) notify("Import terminé.");
    } catch { setError("Fichier illisible : choisissez un export JSON de Mes tâches."); }
  }

  const resetFilters = () => { setView("all"); setProject(null); setStatus("all"); setSearch(""); };
  const emptyText = !tasks.length ? "Rien à faire pour l'instant. Ajoutez votre première tâche ci-dessus."
    : search ? "Aucune tâche ne correspond à votre recherche."
    : view === "late" ? "Aucune tâche en retard. Bravo !"
    : status === "todo" && !open.length ? "Tout est terminé. Profitez-en !"
    : "Aucune tâche ici.";
  const nextTheme = { auto: "dark", dark: "light", light: "auto" }[theme];

  if (authLoading) return <div className="auth-screen"><div className="auth-card"><img className="brand-mark" src={logo} alt="Mes tâches" /><p>Chargement de votre espace…</p></div></div>;
  if (!user) return <div className="auth-screen"><div className="auth-card"><img className="brand-mark" src={logo} alt="Mes tâches" /><p className="eyebrow">ESPACE PERSONNEL</p><h1>{authMode === "login" ? "Bon retour parmi nous" : "Créez votre espace"}</h1><p className="auth-copy">Organisez vos priorités et avancez sereinement.</p><form className="auth-form" onSubmit={submitAuth}>{authMode === "register" && <label>Nom<input name="name" required maxLength="80" autoComplete="name" /></label>}<label>Adresse email<input name="email" type="email" required autoComplete="email" /></label><label>Mot de passe<input name="password" type="password" required minLength="8" autoComplete={authMode === "login" ? "current-password" : "new-password"} /></label>{authError && <p role="alert" className="error">{authError}</p>}<button className="primary auth-submit" disabled={authBusy}>{authBusy ? "Veuillez patienter…" : authMode === "login" ? "Se connecter" : "Créer mon compte"}</button></form><p className="auth-switch">{authMode === "login" ? "Pas encore de compte ?" : "Déjà inscrit ?"} <button className="link" onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setAuthError(""); }}>{authMode === "login" ? "Créer un compte" : "Se connecter"}</button></p></div></div>;

  return (
    <div className="app">
      <header className="top">
        <div className="brand"><img className="brand-mark small" src={logo} alt="Logo Mes tâches" /><div><h1>Mes tâches</h1><span className="welcome">Bonjour, {user.name}</span></div></div>
        <div className="tools">
          <button className="icon" onClick={exportTasks} aria-label="Exporter les tâches" title="Exporter (JSON)"><IconDownload /></button>
          <button className="icon" onClick={() => importRef.current.click()} aria-label="Importer des tâches" title="Importer (JSON)"><IconUpload /></button>
          <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={importTasks} />
          <button className="icon" onClick={() => setTheme(nextTheme)} aria-label={`Thème : ${theme === "auto" ? "automatique" : theme === "dark" ? "sombre" : "clair"}. Changer`} title={`Thème : ${{ auto: "automatique", dark: "sombre", light: "clair" }[theme]}`}>
            {theme === "dark" ? <IconMoon /> : theme === "light" ? <IconSun /> : <span className="auto">A</span>}
          </button>
          <button className="logout" onClick={logout}>Déconnexion</button>
        </div>
      </header>

      <nav aria-label="Vues et projets">
        <div className="nav-group workspace-nav"><button aria-pressed={workspaceView==="dashboard"} onClick={()=>setWorkspaceView("dashboard")}>Tableau de bord</button><button aria-pressed={workspaceView==="tasks"} onClick={()=>setWorkspaceView("tasks")}>Tâches <span className="count">{open.length}</span></button><button aria-pressed={workspaceView==="projects"} onClick={()=>setWorkspaceView("projects")}>Projets <span className="count">{teamProjectList.filter(p=>!p.archived).length}</span></button><button aria-pressed={workspaceView==="personal"} onClick={()=>setWorkspaceView("personal")}>Gestion des catégories <span className="count">{categories.length}</span></button><button aria-pressed={workspaceView==="teams"} onClick={()=>setWorkspaceView("teams")}>Gestion des équipes <span className="count">{teams.length}</span></button></div>
        {user.role === "admin" && <div className="nav-group admin-nav"><button aria-pressed={workspaceView === "admin"} onClick={() => setWorkspaceView("admin")}>Administration</button></div>}
        {workspaceView === "tasks" && <>
        <div className="nav-group">
          {views.map(([v, label, n]) => (
            <button key={v} aria-pressed={view === v} className={v === "late" && n ? "alert" : ""} onClick={() => setView(v)}>
              <span>{label}</span><span className="count">{n}</span>
            </button>
          ))}
        </div>
        {projects.length > 0 && <>
          <h2 className="nav-title">Projets</h2>
          <div className="nav-group">
            <button aria-pressed={project === null} onClick={() => { setProject(null); setDraft({ ...draft, project: "" }); }}>
              <span>Tous</span>
            </button>
            {projects.map(p => (
              <button key={p} aria-pressed={project === p} onClick={() => { setProject(p); setDraft({ ...draft, project: p }); }}>
                <span>{p}</span><span className="count">{open.filter(t => t.project === p).length}</span>
              </button>
            ))}
          </div>
        </>}
        </>}
      </nav>

      <main>
        {workspaceView === "admin" && user.role === "admin" ? <><AdminPanel currentUser={user} /><AdminTasksPanel /></> : workspaceView === "teams" ? <section className="workspace-panel team-page"><div className="dashboard-heading"><div><p className="eyebrow">COLLABORATION</p><h2>Gestion des équipes</h2><p>Créez un espace de travail ou rejoignez une équipe avec son code.</p></div><span className="today-label">{teams.length} équipe{teams.length===1?"":"s"}</span></div>{error&&<p role="alert" className="error">{error}</p>}<div className="team-actions"><form onSubmit={createTeam}><input aria-label="Nom de la nouvelle équipe" placeholder="Nom de l’équipe" value={teamName} onChange={e=>setTeamName(e.target.value)} required maxLength="100"/><button className="primary">Créer une équipe</button></form><form onSubmit={joinTeam}><input aria-label="Code d’invitation" placeholder="Code d’invitation" value={joinCode} onChange={e=>setJoinCode(e.target.value)} required maxLength="12"/><button>Rejoindre</button></form></div>{teams.length>0?<div className="team-cards">{teams.map(t=><article key={t.id} className="team-card"><strong>{t.name}</strong><span>{t.memberCount} membre{t.memberCount===1?"":"s"} · {t.openTasks} tâche{t.openTasks===1?"":"s"} ouverte{t.openTasks===1?"":"s"}</span><small>Invitation : <b>{t.code}</b></small><div className="project-tags">{(teamProjects[t.id]||[]).filter(p=>!p.archived).map(p=><span key={p.id}>{p.name}</span>)}</div><form className="project-create" onSubmit={e=>createProject(t.id,e)}><input name="name" placeholder="Nouveau projet" aria-label={`Nouveau projet dans ${t.name}`} required maxLength="120"/><button>Ajouter un projet</button></form></article>)}</div>:<div className="empty"><p>Vous ne faites encore partie d’aucune équipe.</p></div>}</section> : workspaceView === "personal" ? <section className="personal-page">
          <div className="personal-hero"><div><p className="eyebrow">ESPACE PERSONNEL</p><h2>Gestion des catégories</h2><p>Structurez vos tâches par domaine et retrouvez rapidement vos priorités.</p></div><div className="personal-count"><strong>{categories.length}</strong><span>catégorie{categories.length===1?"":"s"}</span></div></div>
          <div className="personal-summary"><article><span className="summary-icon">▦</span><div><strong>{categories.length}</strong><span>Catégories créées</span></div></article><article><span className="summary-icon">✓</span><div><strong>{tasks.filter(t=>t.categoryId).length}</strong><span>Tâches classées</span></div></article><article><span className="summary-icon">○</span><div><strong>{tasks.filter(t=>!t.categoryId).length}</strong><span>Sans catégorie</span></div></article></div>
          {error&&<p role="alert" className="error">{error}</p>}
          <section className="category-manager"><div className="category-manager-heading"><div><h3>Vos catégories</h3><p>Les catégories vous aident à garder vos tâches organisées.</p></div></div><form className="category-create" onSubmit={createCategory}><label htmlFor="category-name">Nouvelle catégorie</label><div><input id="category-name" placeholder="Ex. Travail, Maison, Études" value={categoryName} onChange={e=>setCategoryName(e.target.value)} required maxLength="80"/><button className="primary">Créer la catégorie</button></div></form>
          {categories.length>0?<div className="personal-category-list">{categories.map(c=>{const count=tasks.filter(t=>t.categoryId===c.id).length;return <article key={c.id} className="personal-category-card"><span className="category-dot" style={{background:c.color}}/><div className="category-card-info"><strong>{c.name}</strong><span>{count===0?"Aucune tâche associée":`${count} tâche${count===1?"":"s"} associée${count===1?"":"s"}`}</span></div><span className="category-card-count">{count}</span><button className="danger" onClick={()=>deleteCategory(c.id)} aria-label={`Supprimer la catégorie ${c.name}`}>Supprimer</button></article>})}</div>:<div className="category-empty"><span>▦</span><h3>Aucune catégorie pour le moment</h3><p>Créez votre première catégorie pour commencer à organiser vos tâches.</p></div>}</section>
        </section> : workspaceView === "projects" ? <section className="projects-page">
          <div className="dashboard-heading"><div><p className="eyebrow">ESPACE DE TRAVAIL</p><h2>Projets</h2><p>Retrouvez les projets de vos équipes et leurs tâches associées.</p></div><button className="primary" onClick={()=>setWorkspaceView("teams")}>Gérer les équipes</button></div>
          <div className="projects-overview"><strong>{teamProjectList.filter(p=>!p.archived).length}</strong><span>projet{teamProjectList.filter(p=>!p.archived).length===1?"":"s"} actif{teamProjectList.filter(p=>!p.archived).length===1?"":"s"}</span><span className="projects-team-total">Dans {teams.length} équipe{teams.length===1?"":"s"}</span></div>
          {teamProjectList.length ? <div className="project-grid">{teamProjectList.map(p=>{const projectTasks=tasks.filter(t=>t.projectId===p.id||(!t.projectId&&t.teamId===p.teamId&&t.project===p.name));const remaining=projectTasks.filter(t=>!t.done).length;return <article key={p.id} className={`project-card ${p.archived?"archived":""}`}><div className="project-card-top"><span className="project-symbol">▦</span><span className={`project-state ${p.archived?"":"active"}`}>{p.archived?"Archivé":"Actif"}</span></div><h3>{p.name}</h3><p className="project-team-name">{p.teamName}</p>{p.description&&<p className="project-description">{p.description}</p>}<div className="project-progress-label"><span>{remaining} tâche{remaining===1?"":"s"} ouverte{remaining===1?"":"s"}</span><span>{projectTasks.length} au total</span></div><div className="project-progress"><span style={{width:`${projectTasks.length?Math.round((projectTasks.filter(t=>t.done).length/projectTasks.length)*100):0}%`}}/></div><button disabled={p.archived} onClick={()=>{setProject(p.name);setView("all");setStatus("all");setWorkspaceView("tasks");}}>{p.archived?"Projet archivé":"Voir les tâches"}</button></article>})}</div> : <div className="projects-empty"><span>▦</span><h3>Aucun projet pour l’instant</h3><p>Créez un projet depuis la page Gestion des équipes pour y organiser les tâches de votre équipe.</p><button className="primary" onClick={()=>setWorkspaceView("teams")}>Aller à la gestion des équipes</button></div>}
        </section> : workspaceView === "dashboard" ? <>
        <div className="dashboard-heading"><div><p className="eyebrow">VOTRE ESPACE</p><h2>Tableau de bord</h2><p>Une vue claire sur ce qui compte aujourd’hui.</p></div><div className="dashboard-actions"><span className="today-label">{new Date().toLocaleDateString("fr-FR", { weekday:"long", day:"numeric", month:"long" })}</span><button className="primary" onClick={()=>{setWorkspaceView("tasks");setStatus("todo");setView("all");requestAnimationFrame(()=>titleRef.current?.focus());}}>+ Nouvelle tâche</button></div></div>
        <section className="stats" aria-label="Résumé">
          <button className="stat-card" onClick={()=>{setWorkspaceView("tasks");setStatus("todo");setView("all");}}><strong>{todoCount}</strong><span>À faire <small>Voir la liste →</small></span></button>
          <button className="stat-card" onClick={()=>{setWorkspaceView("tasks");setStatus("in_progress");setView("all");}}><strong>{inProgressCount}</strong><span>En cours <small>Voir la liste →</small></span></button>
          <button className={`stat-card ${overdueCount ? "stat-late" : ""}`} onClick={()=>{setWorkspaceView("tasks");setStatus("todo");setView("late");}}><strong>{overdueCount}</strong><span>En retard <small>Voir la liste →</small></span></button>
          <button className="stat-card" onClick={()=>{setWorkspaceView("tasks");setStatus("done");setView("all");}}><strong>{doneCount}</strong><span>Terminées <small>Voir la liste →</small></span></button>
          <div className="progress" role="progressbar" aria-label="Avancement" aria-valuenow={progress} aria-valuemin="0" aria-valuemax="100">
            <span style={{ width: progress + "%" }} />
          </div>
          <p className="progress-caption">{progress}% des tâches terminées · {doneCount} sur {tasks.length}</p>
        </section>

        <section className="focus-panel" aria-label="Tâches à surveiller">
          <div className="focus-heading"><h3>À ne pas oublier</h3><span>Vos échéances à surveiller</span></div>
          <div className="focus-columns">
            <div className="focus-column overdue-focus">
              <h4>En retard <span>{open.filter(isLate).length}</span></h4>
              {overdueTasks.length ? overdueTasks.map(t => <button key={t.id} className="focus-task" onClick={() => setEdit(t)}><strong>{t.title}</strong><small>Échue le {new Date(t.due + "T00:00:00").toLocaleDateString("fr-FR", { day:"numeric", month:"short" })}</small></button>) : <p className="focus-empty">Aucune tâche en retard.</p>}
            </div>
            <div className="focus-column">
              <h4>À venir <span>{open.filter(inView.week).length}</span></h4>
              {upcomingTasks.length ? upcomingTasks.map(t => <button key={t.id} className="focus-task" onClick={() => setEdit(t)}><strong>{t.title}</strong><small>{t.due === today() ? "Aujourd’hui" : new Date(t.due + "T00:00:00").toLocaleDateString("fr-FR", { weekday:"short", day:"numeric", month:"short" })}</small></button>) : <p className="focus-empty">Aucune échéance dans les 7 jours.</p>}
            </div>
          </div>
        </section>
        </> : <>
        <div className="dashboard-heading"><div><p className="eyebrow">ORGANISATION</p><h2>Mes tâches</h2><p>Ajoutez, recherchez et suivez l’avancement de vos tâches.</p></div><span className="today-label">{open.length} tâche{open.length===1?"":"s"} en cours</span></div>
        <form className="add" onSubmit={add} aria-label="Nouvelle tâche">
          <div className="add-main">
            <input ref={titleRef} className="title" placeholder="Ajouter une tâche…" title="Raccourci : N" aria-label="Titre" maxLength="200" autoComplete="off" {...field("title")} />
          </div>
          <div className="add-opts">
            <label className="add-field">Projet<input placeholder="Nom du projet" aria-label="Projet" list="projects" maxLength="50" {...field("project")} /></label>
            <label className="add-field">Priorité<select aria-label="Priorité" {...field("priority")}><option value="basse">Basse</option><option value="normale">Normale</option><option value="haute">Haute</option></select></label>
            <label className="add-field">Échéance<input type="date" aria-label="Échéance" {...field("due")} /></label>
            <label className="add-field">Catégorie<select aria-label="Catégorie personnelle" value={draft.categoryId} onChange={e=>setDraft({...draft,categoryId:e.target.value})}><option value="">{categories.length?"Sans catégorie":"Aucune catégorie créée"}</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>{!categories.length&&<button type="button" className="link field-help" onClick={()=>setWorkspaceView("personal")}>Créer une catégorie</button>}</label>
          </div>
          <label className="add-description">Description<textarea rows="3" maxLength="5000" placeholder="Décrivez le résultat attendu, le contexte ou les étapes…" {...field("description")} /></label>
          <datalist id="projects">{projects.map(p => <option key={p} value={p} />)}</datalist>
          <div className="add-footer"><span>Le titre est obligatoire. Les autres détails peuvent être ajoutés maintenant ou plus tard.</span><button className="primary" disabled={!draft.title.trim()}><IconPlus /> Ajouter la tâche</button></div>
        </form>

        <div className="filters">
          <input ref={searchRef} type="search" placeholder="Rechercher…" title="Raccourci : /" aria-label="Rechercher" value={search} onChange={e => setSearch(e.target.value)} />
          <div className="seg" role="group" aria-label="Statut">
            {[["todo", "À faire"], ["in_progress", "En cours"], ["done", "Terminées"], ["all", "Toutes"]].map(([v, label]) => (
              <button key={v} aria-pressed={status === v} onClick={() => setStatus(v)}>{label}</button>
            ))}
          </div>
          <select aria-label="Trier par" value={sort} onChange={e => setSort(e.target.value)}>
            {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>Tri : {s.label}</option>)}
          </select>
        </div>

        {error && <p role="alert" className="error">{error}</p>}

        <ul className="list">
          {shown.map(t => {
            const due = dueInfo(t.due, t.done);
            return (
              <li key={t.id} className={`${t.priority} ${t.done ? "done" : ""}`}>
                <input type="checkbox" checked={t.done} aria-label={(t.done ? "Rouvrir " : "Terminer ") + t.title} onChange={() => toggle(t)} />
                <div className="body">
                  <button className="task-title" onClick={() => setEdit(t)} title="Modifier">{t.title}</button>
                  <select className="task-status" aria-label={`État de ${t.title}`} value={t.status|| (t.done?"done":"todo")} onChange={e=>run(()=>api("/"+t.id+"/status","PATCH",{status:e.target.value}))}><option value="todo">À faire</option><option value="in_progress">En cours</option><option value="done">Terminée</option></select>
                  <div className="meta">
                    {t.description && <span className="task-description">{t.description}</span>}
                    {t.project && <button className="chip project" onClick={() => setProject(t.project)} title="Filtrer sur ce projet">{t.project}</button>}
                    {t.categoryId && categories.find(c=>c.id===t.categoryId) && <span className="chip project">{categories.find(c=>c.id===t.categoryId).name}</span>}
                    {t.priority === "haute" && <span className="chip high">Priorité haute</span>}
                    {t.priority === "basse" && <span className="chip low">Priorité basse</span>}
                    {due && <span className={"chip due " + due.tone}>{due.text}</span>}
                    {t.notes && <span className="chip note" title={t.notes}><IconNote /> Notes</span>}
                  </div>
                </div>
                <div className="actions">
                  <button className="icon" onClick={() => setEdit(t)} aria-label={"Modifier " + t.title} title="Modifier"><IconEdit /></button>
                  <button className="icon" onClick={() => remove(t)} aria-label={"Supprimer " + t.title} title="Supprimer"><IconTrash /></button>
                </div>
              </li>
            );
          })}
        </ul>

        {loaded && !shown.length && (
          <div className="empty">
            <p>{emptyText}</p>
            {tasks.length > 0 && (view !== "all" || project !== null || status !== "all" || search) && <button onClick={resetFilters}>Réinitialiser les filtres</button>}
          </div>
        )}

        {doneCount > 0 && <p className="foot"><button className="link" onClick={clearDone}>Supprimer les {doneCount} tâche{doneCount > 1 ? "s" : ""} terminée{doneCount > 1 ? "s" : ""}</button></p>}
        </>}
      </main>

      {edit && <TaskDialog key={edit.id} task={edit} categories={categories} onSave={saveEdit} onDelete={remove} onClose={() => setEdit(null)} />}

      {toast && (
        <div className="toast" role="status">
          <span>{toast.message}</span>
          {toast.undo && <button onClick={() => { toast.undo(); setToast(null); }}>Annuler</button>}
        </div>
      )}
    </div>
  );
}
