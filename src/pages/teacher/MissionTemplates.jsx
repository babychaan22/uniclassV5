const db = globalThis.__B44_DB__;

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { ROUTES } from '@/lib/routes';

import ClayButton from "@/components/ClayButton";
import ClayCard from "@/components/ClayCard";
import ClayChip from "@/components/ClayChip";
import { BookOpen, Search, Filter, Plus, Trash2, Edit, Copy, Tag, Download, Upload, ChevronUp } from "lucide-react";
import NovaEmptyState from "@/components/mascot/NovaEmptyState";
import NovaMessage from "@/components/NovaMessage";
import MissionPreview from "@/components/teacher/MissionPreview";

const FORMAT_LABELS = {
  manual: "Manual",
  true_false: "True/False",
  multiple_choice: "Multiple Choice",
  drag_drop: "Drag & Drop",
  fill_in_blank: "Fill in Blank",
};

const CATEGORIES = ["All", "Math", "Science", "English", "History", "Language", "Other"];

export default function TeacherMissionTemplates() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [sortBy, setSortBy] = useState("recent"); // recent, popular, alphabetical
  const [previewId, setPreviewId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [msg, setMsg] = useState(null);

  useEffect(() => { load(); }, [user]);

  async function load() {
    if (!user) return;
    try {
      const rows = await db.entities.MissionTemplate.filter({ teacher_id: user.id });
      setTemplates([...(rows || [])].sort((a, b) => (b.created_date || "").localeCompare(a.created_date || "")));
    } catch (err) {
      console.warn('[templates] could not load:', err?.message || err);
    } finally {
      setLoading(false);
    }
  }

  function flash(ok, text) { setMsg({ ok, text }); setTimeout(() => setMsg(null), 2500); }

  const filtered = useMemo(() => {
    let result = [...templates];
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(t => t.title.toLowerCase().includes(q) || (t.description || "").toLowerCase().includes(q));
    }
    if (category !== "All") {
      result = result.filter(t => t.subject === category);
    }
    result.sort((a, b) => {
      if (sortBy === "recent") return (b.created_date || "").localeCompare(a.created_date || "");
      if (sortBy === "popular") return (b.use_count || 0) - (a.use_count || 0);
      return (a.title || "").localeCompare(b.title || "");
    });
    return result;
  }, [templates, search, category, sortBy]);

  async function startEdit(t) {
    setEditingId(t.id);
    setEditForm({ title: t.title, description: t.description || "", subject: t.subject || "Other", tags: (t.tags || []).join(", ") });
  }

  async function saveEdit(t) {
    if (!editForm.title.trim()) { flash(false, "Title is required."); return; }
    try {
      await db.entities.MissionTemplate.update(t.id, {
        title: editForm.title,
        description: editForm.description || null,
        subject: editForm.subject || null,
        tags: editForm.tags.split(",").map(s => s.trim()).filter(Boolean),
      });
      setEditingId(null);
      setEditForm(null);
      await load();
      flash(true, "Template updated.");
    } catch (err) {
      flash(false, err.message || "Could not update template.");
    }
  }

  async function deleteTemplate(t) {
    if (!confirm(`Delete "${t.title}"?`)) return;
    try {
      await db.entities.MissionTemplate.delete(t.id);
      if (previewId === t.id) setPreviewId(null);
      await load();
      flash(true, "Template deleted.");
    } catch (err) {
      flash(false, err.message || "Could not delete template.");
    }
  }

  async function duplicateTemplate(t) {
    try {
      await db.entities.MissionTemplate.create({
        teacher_id: user.id,
        title: `${t.title} (Copy)`,
        description: t.description,
        formative_type: t.formative_type,
        xp_reward: t.xp_reward,
        max_score: t.max_score,
        ai_content: t.ai_content,
        answer_key: t.answer_key,
        target_statuses: t.target_statuses,
        subject: t.subject,
        tags: t.tags,
      });
      await load();
      flash(true, "Template duplicated.");
    } catch (err) {
      flash(false, err.message || "Could not duplicate template.");
    }
  }

  async function exportTemplate(t) {
    const data = {
      title: t.title,
      description: t.description,
      formative_type: t.formative_type,
      xp_reward: t.xp_reward,
      max_score: t.max_score,
      ai_content: t.ai_content,
      answer_key: t.answer_key,
      target_statuses: t.target_statuses,
      subject: t.subject,
      tags: t.tags,
      exported_at: new Date().toISOString(),
      exported_by: user.email,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${t.title.replace(/[^a-z0-9]/gi, "_")}_template.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash(true, "Template exported.");
  }

  function handleImport(file) {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = JSON.parse(e.target.result);
        await db.entities.MissionTemplate.create({
          teacher_id: user.id,
          title: data.title,
          description: data.description,
          formative_type: data.formative_type || "manual",
          xp_reward: data.xp_reward || 100,
          max_score: data.max_score || 10,
          ai_content: data.ai_content,
          answer_key: data.answer_key,
          target_statuses: data.target_statuses || ["On Track", "Developing", "At Risk", "Not enough data"],
          subject: data.subject,
          tags: data.tags,
        });
        await load();
        flash(true, "Template imported.");
      } catch (err) {
        flash(false, "Invalid template file: " + err.message);
      }
    };
    reader.readAsText(file);
  }

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-clay-purple border-t-transparent" /></div>;

  return (
    <div className="mx-auto max-w-6xl space-y-5 sm:space-y-6">
      <section className="grid gap-4 lg:grid-cols-[1fr_minmax(300px,.7fr)] lg:items-center">
        <div>
          <p className="text-sm font-semibold text-[var(--uc-purple)]">Mission template library</p>
          <h1 className="uc-page-title mt-1 text-3xl sm:text-4xl">Your reusable missions</h1>
          <p className="mt-1 text-sm leading-relaxed text-ink/60">Organize, search, and share your formative assessment templates. Build a personal library of go-to missions.</p>
        </div>
        <NovaMessage variant="assessment" tone="violet" title="Templates save prep time.">Load a template, tweak the details, and publish in seconds.</NovaMessage>
      </section>

      {msg && <p className={`font-display font-bold text-sm ${msg.ok ? "text-clay-lime" : "text-clay-coral"}`}>{msg.text}</p>}

      <ClayCard className="p-4">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink/30" />
            <input type="text" className="clay-input pl-10" placeholder="Search templates by title, description..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-ink/40" />
            <select className="clay-input w-auto" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="clay-input w-auto" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="recent">Newest first</option>
              <option value="popular">Most used</option>
              <option value="alphabetical">A–Z</option>
            </select>
          </div>
          <ClayButton color="purple" onClick={() => navigate(ROUTES.TEACHER.MISSIONS)}><Plus className="w-4 h-4" /> Create mission →</ClayButton>
        </div>

        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 rounded-lg border-2 border-ink/10 bg-cream px-3 py-2 text-sm cursor-pointer">
            <input type="file" accept=".json" className="hidden" onChange={(e) => { if (e.target.files?.[0]) handleImport(e.target.files[0]); e.target.value = ""; }} />
            <Upload className="w-4 h-4" /> Import
          </label>
          {templates.length > 0 && (
            <ClayButton variant="outline" onClick={() => {
              const data = templates.map(t => ({
                title: t.title, description: t.description, formative_type: t.formative_type,
                xp_reward: t.xp_reward, max_score: t.max_score, ai_content: t.ai_content,
                answer_key: t.answer_key, target_statuses: t.target_statuses, subject: t.subject, tags: t.tags
              }));
              const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url; a.download = `mission_templates_${new Date().toISOString().slice(0,10)}.json`;
              a.click(); URL.revokeObjectURL(url);
              flash(true, "All templates exported.");
            }}><Download className="w-4 h-4" /> Export all</ClayButton>
          )}
        </div>
      </ClayCard>

      {filtered.length === 0 ? (
        <NovaEmptyState variant="idea" title={search || category !== "All" ? "No matching templates" : "No templates yet"} description={search || category !== "All" ? "Try adjusting your search or filter." : "Save a mission as a template from the Missions page to start your library."} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((t) => {
            const isAi = t.formative_type && t.formative_type !== "manual";
            let questionCount = t.max_score;
            if (isAi && t.ai_content) {
              try {
                const parsed = JSON.parse(t.ai_content);
                if (isAi && t.formative_type !== 'drag_drop' && t.formative_type !== 'fill_in_blank') questionCount = parsed.questions?.length || t.max_score;
                else if (t.formative_type === 'fill_in_blank') questionCount = (parsed.questions || []).reduce((total, q) => total + (String(q.prompt || '').match(/\{\{[^}]+\}\}/g)?.length || 0), 0) || t.max_score;
                else if (t.formative_type === 'drag_drop') questionCount = (parsed.left || []).length || t.max_score;
              } catch {}
            }
            const showPreview = previewId === t.id;
            return (
              <ClayCard key={t.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {editingId === t.id ? (
                      <div className="space-y-2">
                        <input className="clay-input" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} placeholder="Title" />
                        <textarea className="clay-input" rows={2} value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} placeholder="Description (optional)" />
                        <select className="clay-input" value={editForm.subject} onChange={(e) => setEditForm({ ...editForm, subject: e.target.value })}>
                          {CATEGORIES.filter(c => c !== "All").map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                        <input className="clay-input" value={editForm.tags} onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })} placeholder="Tags (comma-separated)" />
                        <div className="flex gap-2">
                          <ClayButton size="sm" color="lime" onClick={() => saveEdit(t)}><Check className="w-3 h-3" /> Save</ClayButton>
                          <ClayButton size="sm" color="cream" onClick={() => { setEditingId(null); setEditForm(null); }}><ChevronUp className="w-3 h-3" /> Cancel</ClayButton>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="font-display font-bold truncate">{t.title}</p>
                        {t.description && <p className="text-xs text-ink/60 mt-0.5 line-clamp-2">{t.description}</p>}
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          <ClayChip color="sun" size="sm">{`+${t.xp_reward} XP`}</ClayChip>
                          <ClayChip color="purple" size="sm">{`/${questionCount} q`}</ClayChip>
                          {isAi && <ClayChip color="purple" size="sm">{FORMAT_LABELS[t.formative_type] || t.formative_type}</ClayChip>}
                          {t.subject && <ClayChip color="sky" size="sm"><Tag className="w-2.5 h-2.5" /> {t.subject}</ClayChip>}
                          {(t.tags || []).slice(0, 2).map(tag => <ClayChip key={tag} color="cream" size="sm">#{tag}</ClayChip>)}
                          {(t.tags || []).length > 2 && <ClayChip color="cream" size="sm">+{(t.tags || []).length - 2} more</ClayChip>}
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => setPreviewId(showPreview ? null : t.id)} className="clay-btn bg-cream px-2 py-2" title={showPreview ? "Hide preview" : "Preview template"}><BookOpen className="w-4 h-4" /></button>
                    {editingId !== t.id && (
                      <>
                        <button onClick={() => startEdit(t)} className="clay-btn bg-cream px-2 py-2" title="Edit template details"><Edit className="w-4 h-4" /></button>
                        <button onClick={() => duplicateTemplate(t)} className="clay-btn bg-cream px-2 py-2" title="Duplicate template"><Copy className="w-4 h-4" /></button>
                        <button onClick={() => exportTemplate(t)} className="clay-btn bg-cream px-2 py-2" title="Export as JSON"><Download className="w-4 h-4" /></button>
                        <button onClick={() => deleteTemplate(t)} className="clay-btn bg-clay-coral text-white px-2 py-2" title="Delete template"><Trash2 className="w-4 h-4" /></button>
                      </>
                    )}
                  </div>
                </div>

                {showPreview && (
                  <div className="mt-3 rounded-xl border-2 border-ink/10 bg-cream p-3">
                    <MissionPreview type={t.formative_type} content={t.ai_content ? JSON.parse(t.ai_content) : {}} />
                    {t.answer_key && t.formative_type !== "manual" && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs font-display font-bold text-ink/70">Show answer key</summary>
                        <pre className="mt-2 text-[10px] bg-white p-2 rounded overflow-auto">{JSON.stringify(JSON.parse(t.answer_key), null, 2)}</pre>
                      </details>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-ink/10">
                  <div className="flex items-center gap-2 text-xs text-ink/50">
                    <span>Used {t.use_count || 0}×</span>
                    {t.created_date && <span>• Created {new Date(t.created_date).toLocaleDateString()}</span>}
                  </div>
                  <ClayButton size="sm" color="purple" onClick={() => navigate(`${ROUTES.TEACHER.MISSIONS}?template=${t.id}`)}>
                    <Plus className="w-3.5 h-3.5" /> New mission
                  </ClayButton>
                </div>
              </ClayCard>
            );
          })}
        </div>
      )}
    </div>
  );
}