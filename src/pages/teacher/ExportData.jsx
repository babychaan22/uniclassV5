const db = globalThis.__B44_DB__;

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { getTeacherClassroom, getClassroomDataset } from "@/lib/teacherClassroom";
import { saveCsv, fileStamp } from "@/lib/csvExport";

import ClayButton from "@/components/ClayButton";
import ClayCard from "@/components/ClayCard";
import { Download, FileText, Loader2 } from "lucide-react";
import { ROUTES } from '@/lib/routes';

export default function ExportData() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(null);

  useEffect(() => { load(); }, [user]);

  async function load() {
    if (!user) return;
    const c = await getTeacherClassroom(user.id);
    if (!c) { navigate(ROUTES.TEACHER.ONBOARDING); return; }
    const ds = await getClassroomDataset(c.id, ['groups', 'members', 'attendance', 'assessments', 'missionsLite', 'submissionsLite']);
    const { members, groups, attendance, missionsLite: missions } = ds;
    const scores = ds.assessments;
    const subs = ds.submissionsLite;
    const gmap = Object.fromEntries(groups.map((g) => [g.id, g.group_number]));
    // Submissions are keyed by GROUP id; missions submissions therefore need
    // a group label, not the member map (the old mmap lookup always missed).
    const groupLabel = (groupId) => `G${gmap[groupId] ?? "?"}`;
    const membersOfGroup = (groupId) => members
      .filter((m) => m.group_id === groupId)
      .map((m) => `${m.last_name}, ${m.first_name}`)
      .join("; ");
    const mmap = Object.fromEntries(members.map((m) => [m.id, `G${gmap[m.group_id] ?? "?"} ${m.last_name}, ${m.first_name}`]));
    const mimap = Object.fromEntries(missions.map((m) => [m.id, m.title]));
    setData({ c, gmap, mmap, scores, attendance, subs, mimap, groupLabel, membersOfGroup });
    setLoading(false);
  }

  function scoresCSV() {
    saveCsv(`scores-${fileStamp(data.c)}.csv`, ["Student", "Group", "Category", "Item", "Score", "Max"],
      data.scores.map((s) => [data.mmap[s.group_member_id] || "—", data.mmap[s.group_member_id]?.split(" ")[0] || "", s.category, s.item_label, s.score, s.max_score]));
  }
  function attCSV() {
    saveCsv(`attendance-${fileStamp(data.c)}.csv`, ["Student", "Group", "Date", "Status"],
      data.attendance.map((a) => [data.mmap[a.group_member_id] || "—", data.mmap[a.group_member_id]?.split(" ")[0] || "", a.attendance_date, a.status]));
  }
  function missionsCSV() {
    saveCsv(`missions-${fileStamp(data.c)}.csv`, ["Group", "Members", "Mission", "Score", "XP", "Graded By"],
      data.subs.map((s) => [
        data.groupLabel(s.group_id),
        data.membersOfGroup(s.group_id) || "—",
        data.mimap[s.mission_id] || "—",
        s.score,
        s.xp_earned,
        s.graded_by === "ai" ? "AI" : "Teacher",
      ]));
  }

  function gradedByLabel(sub) {
    return sub.graded_by === "ai" ? "AI" : "Teacher";
  }

  async function exportPDF() {
    setBusy("pdf");
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF();
    const stamp = new Date().toLocaleString();
    doc.setFontSize(18);
    doc.text(`${data.c.grade_level} ${data.c.section} — Class Report`, 14, 18);
    doc.setFontSize(10);
    doc.text(`Generated ${stamp}`, 14, 26);
    let y = 36;

    const section = (title, rows, renderLine) => {
      if (y > 270) { doc.addPage(); y = 16; }
      doc.setFontSize(13);
      doc.text(`${title} (${rows.length} ${rows.length === 1 ? "record" : "records"})`, 14, y);
      y += 6;
      doc.setFontSize(9);
      if (!rows.length) {
        doc.setTextColor(130);
        doc.text("No records for this class.", 14, y);
        doc.setTextColor(0);
        y += 6;
        return;
      }
      rows.forEach((row) => {
        doc.text(renderLine(row), 14, y);
        y += 5;
        if (y > 280) { doc.addPage(); y = 16; }
      });
      y += 4;
    };

    section("Scores", data.scores, (s) => `${data.mmap[s.group_member_id] || "—"} | ${s.category} | ${s.item_label} | ${s.score}/${s.max_score}`);
    section("Attendance", data.attendance, (a) => `${data.mmap[a.group_member_id] || "—"} | ${a.attendance_date} | ${a.status}`);
    section("Mission Submissions", data.subs, (s) => `${data.mimap[s.mission_id] || "—"} | ${data.groupLabel(s.group_id)} | ${s.score} → ${s.xp_earned} XP | ${gradedByLabel(s)}`);
    doc.save(`class-report-${fileStamp(data.c)}.pdf`);
    setBusy(null);
  }

  if (loading) return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 border-4 border-clay-purple border-t-transparent rounded-full animate-spin" /></div>;

  const emptyClass = data.scores.length === 0 && data.attendance.length === 0 && data.subs.length === 0;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-display font-extrabold mb-1 flex items-center gap-2"><Download className="w-6 h-6" /> Data Export</h1>
        <p className="text-ink/60 text-sm">Download CSV or PDF reports of scores, attendance, and mission history for {data.c.grade_level} {data.c.section}.</p>
      </div>

      {emptyClass && (
        <ClayCard className="p-4 text-sm text-ink/60">No records yet for this class — attendance, scores, and mission submissions will appear here as soon as class data exists.</ClayCard>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <ClayCard className="p-4 text-center">
          <FileText className="w-6 h-6 mx-auto text-clay-purple mb-2" />
          <p className="font-display font-bold text-sm mb-3">Scores CSV</p>
          <p className="text-xs text-ink/50 mb-3">{data.scores.length} {data.scores.length === 1 ? "record" : "records"}</p>
          <ClayButton color="sky" size="sm" className="w-full" onClick={scoresCSV} disabled={!data.scores.length}><Download className="w-4 h-4" /> Download</ClayButton>
        </ClayCard>
        <ClayCard className="p-4 text-center">
          <FileText className="w-6 h-6 mx-auto text-clay-sky mb-2" />
          <p className="font-display font-bold text-sm mb-3">Attendance CSV</p>
          <p className="text-xs text-ink/50 mb-3">{data.attendance.length} {data.attendance.length === 1 ? "record" : "records"}</p>
          <ClayButton color="sky" size="sm" className="w-full" onClick={attCSV} disabled={!data.attendance.length}><Download className="w-4 h-4" /> Download</ClayButton>
        </ClayCard>
        <ClayCard className="p-4 text-center">
          <FileText className="w-6 h-6 mx-auto text-clay-lime mb-2" />
          <p className="font-display font-bold text-sm mb-3">Missions CSV</p>
          <p className="text-xs text-ink/50 mb-3">{data.subs.length} {data.subs.length === 1 ? "record" : "records"}</p>
          <ClayButton color="sky" size="sm" className="w-full" onClick={missionsCSV} disabled={!data.subs.length}><Download className="w-4 h-4" /> Download</ClayButton>
        </ClayCard>
        <ClayCard className="p-4 text-center">
          <FileText className="w-6 h-6 mx-auto text-clay-coral mb-2" />
          <p className="font-display font-bold text-sm mb-3">PDF Report</p>
          <p className="text-xs text-ink/50 mb-3">Full report — {data.scores.length + data.attendance.length + data.subs.length} records, no truncation</p>
          <ClayButton color="coral" size="sm" className="w-full" onClick={exportPDF} disabled={busy === "pdf" || emptyClass}>
            {busy === "pdf" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download
          </ClayButton>
        </ClayCard>
      </div>
    </div>
  );
}
