import { useState, useEffect } from "react";
import { X, Copy } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { getTeacherClassrooms } from "@/lib/teacherClassroom";
import { invalidateReadCache, db } from "@/api/supabaseClient";
import ClayButton from "@/components/ClayButton";
import ClayCard from "@/components/ClayCard";
import { formatMissionDeadline } from "@/lib/missionProgress";
import { getTodayManila } from "@/lib/week";

const STATUS_OPTIONS = ["On Track", "Developing", "At Risk", "Not enough data"];

function BulkMissionAssignmentBase({ isOpen, onClose, onSuccess, initialMission }) {
  const { user } = useAuth();
  const [teacherClasses, setTeacherClasses] = useState([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [classConfigs, setClassConfigs] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState(null);

  useEffect(() => {
    if (isOpen) {
      loadTeacherClasses();
    }
  }, [isOpen]);

  async function loadTeacherClasses() {
    if (!user) return;
    try {
      const classes = await getTeacherClassrooms(user.id);
      setTeacherClasses(classes);
      const initialConfigs = {};
      classes.forEach((c) => {
        const deadline = getTodayManila();
        const deadlineAt = new Date(`${deadline}T23:59:00+08:00`).toISOString();
        initialConfigs[c.id] = {
          enabled: false,
          deadline: deadline,
          deadlineTime: "23:59",
          xpReward: initialMission?.xp_reward || 100,
          maxScore: initialMission?.max_score || 10,
          targetStatuses: [...(initialMission?.target_statuses || STATUS_OPTIONS)],
        };
      });
      setClassConfigs(initialConfigs);
    } catch (err) {
      console.error("Failed to load teacher classes:", err);
    } finally {
      setLoadingClasses(false);
    }
  }

  function updateClassConfig(classId, updates) {
    setClassConfigs((prev) => ({
      ...prev,
      [classId]: { ...prev[classId], ...updates },
    }));
  }

  function copyToAll(sourceClassId) {
    const source = classConfigs[sourceClassId];
    if (!source) return;
    const newConfigs = {};
    Object.keys(classConfigs).forEach((id) => {
      if (id !== sourceClassId && classConfigs[id].enabled) {
        newConfigs[id] = { ...classConfigs[id], ...source };
      }
    });
    setClassConfigs((prev) => ({ ...prev, ...newConfigs }));
    setSubmitMessage(`Copied settings from class ${sourceClassId.slice(0, 8)} to other enabled classes.`);
    setTimeout(() => setSubmitMessage(null), 3000);
  }

  async function handleSubmit() {
    const enabledConfigs = Object.entries(classConfigs).filter(([_, config]) => config.enabled);
    if (enabledConfigs.length === 0) {
      setSubmitMessage("Enable at least one class to assign the mission.");
      return;
    }

    setSubmitting(true);
    setSubmitMessage(null);

    try {
      const baseMission = {
        title: initialMission?.title || "Untitled Mission",
        description: initialMission?.description || "",
        formative_type: initialMission?.formative_type || "manual",
        xp_reward: initialMission?.xp_reward || 100,
        max_score: initialMission?.max_score || 10,
        learning_target: initialMission?.learning_target || "",
        success_criteria: initialMission?.success_criteria || "",
        assessment_purpose: initialMission?.assessment_purpose || "quick_check",
        student_instructions: initialMission?.student_instructions || "",
        prior_knowledge: initialMission?.prior_knowledge || "",
        intervention_context: initialMission?.intervention_context || null,
        ai_content: initialMission?.ai_content,
        answer_key: initialMission?.answer_key,
      };

      let created = 0;
      for (const [classId, config] of enabledConfigs) {
        const deadlineAt = config.deadline
          ? new Date(`${config.deadline}T${config.deadlineTime}:00+08:00`).toISOString()
          : undefined;

        await db.entities.Mission.create({
          classroom_id: classId,
          title: baseMission.title,
          description: baseMission.description,
          xp_reward: config.xpReward,
          max_score: config.maxScore,
          deadline: config.deadline || undefined,
          deadline_at: deadlineAt,
          is_active: false,
          created_by: user.id,
          applies_to_all_classes: false,
          target_classroom_ids: [classId],
          target_statuses: config.targetStatuses,
          formative_type: baseMission.formative_type,
          ai_content: baseMission.ai_content
            ? JSON.stringify({
                learning_target: baseMission.learning_target,
                success_criteria: baseMission.success_criteria?.split("\n").filter(Boolean) || [],
                student_instructions: baseMission.student_instructions,
                assessment_purpose: baseMission.assessment_purpose,
                intervention_context: baseMission.intervention_context || undefined,
                estimated_minutes: baseMission.ai_content?.estimated_minutes,
                ...(baseMission.formative_type === "drag_drop"
                  ? { left: baseMission.ai_content.left, right: baseMission.ai_content.right, feedback: baseMission.ai_content.feedback || {} }
                  : { questions: baseMission.ai_content.questions }),
              })
            : (baseMission.learning_target || baseMission.success_criteria || baseMission.intervention_context)
              ? JSON.stringify({
                  learning_target: baseMission.learning_target,
                  success_criteria: baseMission.success_criteria?.split("\n").filter(Boolean) || [],
                  assessment_purpose: baseMission.assessment_purpose,
                  intervention_context: baseMission.intervention_context || undefined,
                })
              : undefined,
          answer_key: baseMission.ai_content && baseMission.answer_key
            ? JSON.stringify({ answers: baseMission.answer_key.answers, retry_variants: baseMission.answer_key.retry_variants || [] })
            : undefined,
        });
        created++;
      }

      invalidateReadCache();
      setSubmitMessage(`Successfully created ${created} mission${created === 1 ? "" : "s"}.`);
      if (onSuccess) onSuccess(created);
      setTimeout(() => onClose(), 1500);
    } catch (err) {
      console.error("Bulk mission assignment failed:", err);
      setSubmitMessage(`Failed: ${err.message || "Please try again."}`);
    } finally {
      setSubmitting(false);
    }
  }

  if (!isOpen) return null;

  const enabledCount = Object.values(classConfigs).filter((c) => c.enabled).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 flex items-center justify-between border-b border-ink/10 bg-white px-4 py-3 rounded-t-2xl z-10">
          <h2 className="font-display text-lg font-extrabold">Bulk Mission Assignment</h2>
          <button type="button" className="p-1 rounded-lg hover:bg-ink/5" onClick={onClose}><X className="w-5 h-5" /></button>
        </div>

        <div className="p-4 space-y-4">
          {loadingClasses ? (
            <div className="flex items-center justify-center py-12"><div className="w-8 h-8 border-4 border-clay-purple border-t-transparent rounded-full animate-spin" /></div>
          ) : (
            <>
              <p className="text-sm text-ink/60">Select classes and customize settings for each. The mission will be created as a draft in each selected class.</p>

              {submitMessage && (
                <div className={`rounded-lg p-3 text-sm ${submitMessage.startsWith("Successfully") ? "bg-[var(--uc-green-soft)] text-[#4d8c29]" : "bg-[#FFF0F3] text-[#B94B63]"}`}>
                  {submitMessage}
                </div>
              )}

              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {teacherClasses.map((cls) => {
                  const config = classConfigs[cls.id] || {};
                  const deadlineLabel = config.deadline ? formatMissionDeadline(config.deadlineAt || `${config.deadline}T${config.deadlineTime}:00+08:00`) : "No deadline";
                  return (
                    <ClayCard key={cls.id} className={`p-4 ${config.enabled ? "ring-2 ring-[var(--uc-purple)]" : ""}`}>
                      <div className="flex items-start justify-between mb-3">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={config.enabled}
                            onChange={(e) => updateClassConfig(cls.id, { enabled: e.target.checked })}
                            className="w-4 h-4 rounded border-ink/30 text-[var(--uc-purple)] focus:ring-[var(--uc-purple)]"
                          />
                          <div>
                            <p className="font-display font-bold text-sm">{cls.grade_level} {cls.section}</p>
                            <p className="text-xs text-ink/50">{cls.school_year} · {cls.subject || "General"}</p>
                          </div>
                        </label>
                        {config.enabled && (
                          <ClayButton variant="ghost" size="xs" onClick={() => copyToAll(cls.id)} title="Copy these settings to other enabled classes">
                            <Copy className="w-3 h-3" />
                          </ClayButton>
                        )}
                      </div>

                      {config.enabled && (
                        <div className="space-y-3 pt-2 border-t border-ink/10">
                          <div className="grid gap-2 sm:grid-cols-2">
                            <label className="text-xs text-ink/55">Deadline<input type="date" value={config.deadline} onChange={(e) => updateClassConfig(cls.id, { deadline: e.target.value })} className="clay-input mt-1 text-xs" min={getTodayManila()} /></label>
                            <label className="text-xs text-ink/55">Time<input type="time" value={config.deadlineTime} onChange={(e) => updateClassConfig(cls.id, { deadlineTime: e.target.value })} className="clay-input mt-1 text-xs" /></label>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <label className="text-xs text-ink/55">XP Reward<input type="number" value={config.xpReward} onChange={(e) => updateClassConfig(cls.id, { xpReward: Number(e.target.value) })} className="clay-input mt-1 text-xs" min="0" max="10000" /></label>
                            <label className="text-xs text-ink/55">Max Score<input type="number" value={config.maxScore} onChange={(e) => updateClassConfig(cls.id, { maxScore: Number(e.target.value) })} className="clay-input mt-1 text-xs" min="1" max="100" /></label>
                          </div>
                          <div>
                            <label className="text-xs text-ink/55 block mb-1">Target statuses</label>
                            <div className="flex flex-wrap gap-1.5">
                              {STATUS_OPTIONS.map((status) => (
                                <label key={status} className={`rounded-full px-2 py-1 text-[10px] font-display font-bold cursor-pointer transition-colors ${config.targetStatuses.includes(status) ? "bg-[var(--uc-purple)] text-white" : "bg-[var(--uc-purple-soft)] text-[var(--uc-purple)]"}`}>
                                  <input type="checkbox" checked={config.targetStatuses.includes(status)} onChange={(e) => {
                                    updateClassConfig(cls.id, {
                                      targetStatuses: e.target.checked
                                        ? [...config.targetStatuses, status]
                                        : config.targetStatuses.filter((s) => s !== status),
                                    });
                                  }} className="sr-only" />{status}
                                </label>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </ClayCard>
                  );
                })}
              </div>

              {teacherClasses.length === 0 && (
                <ClayCard className="p-4 text-center text-ink/60">No other classes found. Create a mission from the main form instead.</ClayCard>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-ink/10">
                <ClayButton variant="outline" onClick={onClose} disabled={submitting}>Cancel</ClayButton>
<ClayButton color="purple" onClick={handleSubmit} disabled={submitting || enabledCount === 0}>
                  {submitting ? (
                    <>Create {enabledCount} mission{enabledCount === 1 ? "" : "s"}...</>
                  ) : (
                    <>Create {enabledCount} mission{enabledCount === 1 ? "" : "s"}</>
                  )}
                </ClayButton>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function BulkMissionAssignment({ isOpen, onClose, onSuccess, initialMission }) {
  return <BulkMissionAssignmentBase isOpen={isOpen} onClose={onClose} onSuccess={onSuccess} initialMission={initialMission} />;
}