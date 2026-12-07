const db = globalThis.__B44_DB__;

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { getTeacherClassroom, getClassroomDataset } from "@/lib/teacherClassroom";
import { saveCsv, saveExcel, fileStamp } from "@/lib/csvExport";
import { computeClassification } from "@/lib/classification";
import { computeAttendanceRate, computeActivityPct, computeCategoryPct, computeParticipationPoints, signedPoints } from "@/lib/stats";
import { getMissionProgress, getMissionMaxScore, isDailyFoundationMission } from "@/lib/missionProgress";
import { downloadStudentReportCards } from "@/lib/studentPdf";

import ClayButton from "@/components/ClayButton";
import ClayCard from "@/components/ClayCard";
import ClayChip from "@/components/ClayChip";
import { Download, FileText, Loader2, Users, FileSpreadsheet } from "lucide-react";
import { ROUTES } from '@/lib/routes';

export default function ExportData() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(null);
  const [attFrom, setAttFrom] = useState("");
  const [attTo, setAttTo] = useState("");

  useEffect(() => { load(); }, [user]);

  async function load() {
    if (!user) return;
    const c = await getTeacherClassroom(user.id);
    if (!c) { navigate(ROUTES.TEACHER.ONBOARDING); return; }
    const ds = await getClassroomDataset(c.id, ['groups', 'members', 'settings', 'terms', 'attendance', 'scores', 'activities', 'assessments', 'logs', 'missionsLite', 'submissionsLite']);
    const { groups, members, settings, terms, attendance, scores, activities, assessments, logs, missionsLite: missions } = ds;
    const subs = ds.submissionsLite;
    const gmap = Object.fromEntries(groups.map((g) => [g.id, g.group_number]));
    const groupLabel = (groupId) => `G${gmap[groupId] ?? "?"}`;
    const membersOfGroup = (groupId) => members
      .filter((m) => m.group_id === groupId)
      .map((m) => `${m.last_name}, ${m.first_name}`)
      .join("; ");
    const mmap = Object.fromEntries(members.map((m) => [m.id, `G${gmap[m.group_id] ?? "?"} ${m.last_name}, ${m.first_name}`]));
    const mimap = Object.fromEntries(missions.map((m) => [m.id, m.title]));
    setData({ c, groups, members, gmap, mmap, scores, activities, assessments, attendance, subs, missions, logs, settings, terms, mimap, groupLabel, membersOfGroup });
    setLoading(false);
  }

  const term = data?.terms ? (data.terms.find((t) => t.is_active) || data.terms[0] || null) : null;

  function scoresCSV() {
    saveCsv(`scores-${fileStamp(data.c)}.csv`, ["Student", "Group", "Category", "Item", "Score", "Max"],
      data.assessments.map((s) => [data.mmap[s.group_member_id] || "—", data.mmap[s.group_member_id]?.split(" ")[0] || "", s.category, s.item_label, s.score, s.max_score]));
  }
  
  function scoresExcel() {
    saveExcel(`scores-${fileStamp(data.c)}.xlsx`, [{
      sheetName: "Scores",
      headers: ["Student", "Group", "Category", "Item", "Score", "Max"],
      rows: data.assessments.map((s) => [data.mmap[s.group_member_id] || "—", data.mmap[s.group_member_id]?.split(" ")[0] || "", s.category, s.item_label, s.score, s.max_score]),
    }]);
  }

  function attCSV() {
    const inRange = (a) => (!attFrom || a.attendance_date >= attFrom) && (!attTo || a.attendance_date <= attTo);
    const rows = data.attendance.filter(inRange);
    const suffix = attFrom || attTo ? `-${attFrom || "start"}-to-${attTo || "today"}` : "";
    saveCsv(`attendance-${fileStamp(data.c)}${suffix}.csv`, ["Student", "Group", "Date", "Status"],
      rows.map((a) => [data.mmap[a.group_member_id] || "—", data.mmap[a.group_member_id]?.split(" ")[0] || "", a.attendance_date, a.status]));
  }
  
  function attExcel() {
    const inRange = (a) => (!attFrom || a.attendance_date >= attFrom) && (!attTo || a.attendance_date <= attTo);
    const rows = data.attendance.filter(inRange);
    const suffix = attFrom || attTo ? `-${attFrom || "start"}-to-${attTo || "today"}` : "";
    saveExcel(`attendance-${fileStamp(data.c)}${suffix}.xlsx`, [{
      sheetName: "Attendance",
      headers: ["Student", "Group", "Date", "Status"],
      rows: rows.map((a) => [data.mmap[a.group_member_id] || "—", data.mmap[a.group_member_id]?.split(" ")[0] || "", a.attendance_date, a.status]),
    }]);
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
  
  function missionsExcel() {
    saveExcel(`missions-${fileStamp(data.c)}.xlsx`, [{
      sheetName: "Missions",
      headers: ["Group", "Members", "Mission", "Score", "XP", "Graded By"],
      rows: data.subs.map((s) => [
        data.groupLabel(s.group_id),
        data.membersOfGroup(s.group_id) || "—",
        data.mimap[s.mission_id] || "—",
        s.score,
        s.xp_earned,
        s.graded_by === "ai" ? "AI" : "Teacher",
      ]),
    }]);
  }

  /**
   * One row per learner with the full standing picture: attendance rate,
   * activity score totals, mission completion and accuracy, personal points,
   * and the whole-group point pool. Mirrors the dashboard's own math.
   */
  function masterRows() {
    const { members, groups, attendance, assessments, scores, activities, logs, missions, subs, settings } = data;
    const weights = settings[0] || {};
    const gradedMissions = missions.filter((m) => !isDailyFoundationMission(m));
    const missionStats = gradedMissions.map((mission) => {
      const progress = getMissionProgress(mission, subs, groups, members);
      return {
        individual: progress.individual,
        max: getMissionMaxScore(mission),
        recipients: new Map(progress.submissions.map((s) => [progress.individual ? s.group_member_id : s.group_id, s])),
      };
    });
    const groupPool = (groupId) => logs
      .filter((log) => log.group_id === groupId)
      .reduce((sum, log) => sum + signedPoints(log), 0);
    const groupPoolCache = new Map();

    return members.map((m) => {
      const att = computeAttendanceRate(m.id, attendance, term);
      const act = computeActivityPct(m.id, scores, activities);
      const quiz = computeCategoryPct(m.id, assessments, "quiz", term);
      const exam = computeCategoryPct(m.id, assessments, "major_exam", term);
      const perf = computeCategoryPct(m.id, assessments, "performance_task", term);
      const pts = computeParticipationPoints(m.id, logs);
      const categories = [
        { key: "attendance_rate", value: att.rate, count: att.count },
        { key: "activity_score_pct", value: act.pct, count: act.count },
        { key: "quiz_pct", value: quiz.pct, count: quiz.count },
        { key: "major_exam_pct", value: exam.pct, count: exam.count },
        { key: "performance_task_pct", value: perf.pct, count: perf.count },
      ];
      const cls = computeClassification(categories, weights);

      let completed = 0;
      let earnedScore = 0;
      let possibleScore = 0;
      for (const stat of missionStats) {
        const mine = stat.recipients.get(stat.individual ? m.id : m.group_id);
        if (!mine) continue;
        completed += 1;
        earnedScore += Number(mine.score) || 0;
        possibleScore += stat.max;
      }
      if (!groupPoolCache.has(m.group_id)) groupPoolCache.set(m.group_id, groupPool(m.group_id));
      const groupPoints = groupPoolCache.get(m.group_id);

      return {
        member: m,
        group: groups.find((g) => g.id === m.group_id),
        att, act, pts, cls,
        missionCompletion: gradedMissions.length ? Math.round((completed / gradedMissions.length) * 100) : 0,
        missionCompleted: completed,
        missionTotal: gradedMissions.length,
        missionAccuracy: possibleScore > 0 ? Math.round((earnedScore / possibleScore) * 100) : 0,
        groupPoints,
      };
    });
  }

  function masterCSV() {
    const rows = masterRows().map((r) => [
      `${r.member.last_name}, ${r.member.first_name}`,
      r.group ? `G${r.group.group_number}` : "—",
      `${Math.round(r.att.rate)}%`,
      `${Math.round(r.act.pct)}%`,
      r.missionTotal ? `${r.missionCompleted}/${r.missionTotal} (${r.missionCompletion}%)` : "0/0 (0%)",
      `${r.missionAccuracy}%`,
      Math.round(r.pts),
      Math.round(r.groupPoints),
    ]);
    saveCsv(`student-records-${fileStamp(data.c)}.csv`, [
      "Student", "Group", "Attendance %", "Activity score avg %", "Mission completion", "Mission accuracy %", "Total personal points", "Total group points",
    ], rows);
  }
  
  function masterExcel() {
    const rows = masterRows().map((r) => [
      `${r.member.last_name}, ${r.member.first_name}`,
      r.group ? `G${r.group.group_number}` : "—",
      `${Math.round(r.att.rate)}%`,
      `${Math.round(r.act.pct)}%`,
      r.missionTotal ? `${r.missionCompleted}/${r.missionTotal} (${r.missionCompletion}%)` : "0/0 (0%)",
      `${r.missionAccuracy}%`,
      Math.round(r.pts),
      Math.round(r.groupPoints),
    ]);
    saveExcel(`student-records-${fileStamp(data.c)}.xlsx`, [{
      sheetName: "Student Records",
      headers: ["Student", "Group", "Attendance %", "Activity score avg %", "Mission completion", "Mission accuracy %", "Total personal points", "Total group points"],
      rows,
    }]);
  }

  async function exportStudentCards() {
    setBusy("cards");
    const { members, groups, attendance, assessments, scores, activities, logs, settings } = data;
    const weights = settings[0] || {};
    const absentByMember = new Map();
    for (const a of attendance) {
      if (a.status === "absent" && term && a.attendance_date >= (term.start_date || "") && a.attendance_date <= (term.end_date || "9999")) {
        if (!absentByMember.has(a.group_member_id)) absentByMember.set(a.group_member_id, []);
        absentByMember.get(a.group_member_id).push(a.attendance_date);
      }
    }
    const memberRows = members.map((m) => {
      const att = computeAttendanceRate(m.id, attendance, term);
      const act = computeActivityPct(m.id, scores, activities);
      const quiz = computeCategoryPct(m.id, assessments, "quiz", term);
      const exam = computeCategoryPct(m.id, assessments, "major_exam", term);
      const perf = computeCategoryPct(m.id, assessments, "performance_task", term);
      const pts = computeParticipationPoints(m.id, logs);
      const categories = [
        { key: "attendance_rate", value: att.rate, count: att.count },
        { key: "activity_score_pct", value: act.pct, count: act.count },
        { key: "quiz_pct", value: quiz.pct, count: quiz.count },
        { key: "major_exam_pct", value: exam.pct, count: exam.count },
        { key: "performance_task_pct", value: perf.pct, count: perf.count },
      ];
      const cls = computeClassification(categories, weights);
      return {
        member: m,
        group: groups.find((g) => g.id === m.group_id),
        att, act, quiz, exam, perf, pts, cls,
        absentDates: (absentByMember.get(m.id) || []).sort(),
      };
    });
    await downloadStudentReportCards({ classroom: data.c, term, memberRows, todayStr: new Date().toLocaleString() });
    setBusy(null);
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

    section("Scores", data.assessments, (s) => `${data.mmap[s.group_member_id] || "—"} | ${s.category} | ${s.item_label} | ${s.score}/${s.max_score}`);
    section("Attendance", data.attendance, (a) => `${data.mmap[a.group_member_id] || "—"} | ${a.attendance_date} | ${a.status}`);
    section("Mission Submissions", data.subs, (s) => `${data.mimap[s.mission_id] || "—"} | ${data.groupLabel(s.group_id)} | ${s.score} → ${s.xp_earned} XP | ${gradedByLabel(s)}`);
    doc.save(`class-report-${fileStamp(data.c)}.pdf`);
    setBusy(null);
  }

  if (loading) return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 border-4 border-clay-purple border-t-transparent rounded-full animate-spin" /></div>;

  const emptyClass = data.assessments.length === 0 && data.attendance.length === 0 && data.subs.length === 0;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-display font-extrabold mb-1 flex items-center gap-2"><Download className="w-6 h-6" /> Data Export</h1>
        <p className="text-ink/60 text-sm">Download CSV, Excel, or PDF reports of scores, attendance, and mission history for {data.c.grade_level} {data.c.section}.</p>
      </div>

      {emptyClass && (
        <ClayCard className="p-4 text-sm text-ink/60">No records yet for this class — attendance, scores, and mission submissions will appear here as soon as class data exists.</ClayCard>
      )}

      <ClayCard className="p-4">
        <div className="flex items-center gap-3 mb-3"><Users className="w-6 h-6 text-clay-purple" /><div><p className="font-display font-bold text-sm">Full student records (CSV / Excel)</p><p className="text-xs text-ink/55">One row per student: attendance %, activity score avg, mission completion & accuracy, personal and group points.</p></div></div>
        <div className="flex flex-wrap gap-2">
          <ClayButton color="purple" size="sm" className="w-full sm:w-auto" onClick={masterCSV} disabled={!data.members.length}><Download className="w-4 h-4" /> Download master CSV ({data.members.length} students)</ClayButton>
          <ClayButton color="purple" variant="outline" size="sm" className="w-full sm:w-auto" onClick={masterExcel} disabled={!data.members.length}><FileSpreadsheet className="w-4 h-4" /> Download master Excel</ClayButton>
        </div>
      </ClayCard>

      <ClayCard className="p-4">
        <div className="flex items-center gap-3 mb-3"><FileText className="w-6 h-6 text-clay-coral" /><div><p className="font-display font-bold text-sm">Student report cards (PDF)</p><p className="text-xs text-ink/55">One page per student — attendance, quiz and exam averages, activity standing, points, and absence dates for the active term{term ? ` (${term.term_label})` : ""}.</p></div></div>
        <ClayButton color="coral" size="sm" className="w-full sm:w-auto" onClick={exportStudentCards} disabled={busy === "cards" || !data.members.length}>
          {busy === "cards" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download report cards ({data.members.length} students)
        </ClayButton>
      </ClayCard>

      <div className="grid sm:grid-cols-2 gap-3">
        <ClayCard className="p-4 text-center">
          <FileText className="w-6 h-6 mx-auto text-clay-purple mb-2" />
          <p className="font-display font-bold text-sm mb-3">Scores (CSV / Excel)</p>
          <p className="text-xs text-ink/50 mb-3">{data.assessments.length} {data.assessments.length === 1 ? "record" : "records"}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <ClayButton color="sky" size="sm" className="w-full sm:w-auto" onClick={scoresCSV} disabled={!data.assessments.length}><Download className="w-4 h-4" /> CSV</ClayButton>
            <ClayButton color="sky" variant="outline" size="sm" className="w-full sm:w-auto" onClick={scoresExcel} disabled={!data.assessments.length}><FileSpreadsheet className="w-4 h-4" /> Excel</ClayButton>
          </div>
        </ClayCard>
        <ClayCard className="p-4 text-center">
          <FileText className="w-6 h-6 mx-auto text-clay-sky mb-2" />
          <p className="font-display font-bold text-sm mb-3">Attendance (CSV / Excel)</p>
          <div className="grid grid-cols-2 gap-2 mb-2">
            <label className="text-xs text-ink/55 text-left">From<input type="date" value={attFrom} onChange={(e) => setAttFrom(e.target.value)} className="clay-input mt-1 text-xs" /></label>
            <label className="text-xs text-ink/55 text-left">To<input type="date" value={attTo} onChange={(e) => setAttTo(e.target.value)} className="clay-input mt-1 text-xs" /></label>
          </div>
          <p className="text-xs text-ink/50 mb-3">{data.attendance.length} {data.attendance.length === 1 ? "record" : "records"} · leave blank for all dates</p>
          <div className="flex flex-wrap justify-center gap-2">
            <ClayButton color="sky" size="sm" className="w-full sm:w-auto" onClick={attCSV} disabled={!data.attendance.length}><Download className="w-4 h-4" /> CSV</ClayButton>
            <ClayButton color="sky" variant="outline" size="sm" className="w-full sm:w-auto" onClick={attExcel} disabled={!data.attendance.length}><FileSpreadsheet className="w-4 h-4" /> Excel</ClayButton>
          </div>
        </ClayCard>
        <ClayCard className="p-4 text-center">
          <FileText className="w-6 h-6 mx-auto text-clay-lime mb-2" />
          <p className="font-display font-bold text-sm mb-3">Missions (CSV / Excel)</p>
          <p className="text-xs text-ink/50 mb-3">{data.subs.length} {data.subs.length === 1 ? "record" : "records"}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <ClayButton color="sky" size="sm" className="w-full sm:w-auto" onClick={missionsCSV} disabled={!data.subs.length}><Download className="w-4 h-4" /> CSV</ClayButton>
            <ClayButton color="sky" variant="outline" size="sm" className="w-full sm:w-auto" onClick={missionsExcel} disabled={!data.subs.length}><FileSpreadsheet className="w-4 h-4" /> Excel</ClayButton>
          </div>
        </ClayCard>
        <ClayCard className="p-4 text-center">
          <FileText className="w-6 h-6 mx-auto text-clay-coral mb-2" />
          <p className="font-display font-bold text-sm mb-3">PDF Class Report</p>
          <p className="text-xs text-ink/50 mb-3">Raw lists — {data.assessments.length + data.attendance.length + data.subs.length} records, no truncation</p>
          <ClayButton color="coral" size="sm" className="w-full" onClick={exportPDF} disabled={busy === "pdf" || emptyClass}>
            {busy === "pdf" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download
          </ClayButton>
        </ClayCard>
      </div>

      <ClayChip color="cream">Exports use the active grading term{term ? `: ${term.term_label}` : " (none set — showing everything)"}</ClayChip>
    </div>
  );
}