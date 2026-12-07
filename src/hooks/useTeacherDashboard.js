import { useEffect, useState, useCallback } from 'react';
import { db } from '@/api/supabaseClient';
import { supabase } from '@/api/supabaseClient';
import {
  getTeacherClassroom,
  getTeacherClassrooms,
  getClassroomDataset,
  invalidateClassroomDataset,
  ACTIVE_TEACHER_CLASSROOM_KEY,
} from '@/lib/teacherClassroom';
import { computeClassification } from '@/lib/classification';
import {
  computeAttendanceRate, computeActivityPct, computeParticipationPoints, computeCategoryPct, signedPoints,
} from '@/lib/stats';
import { getWeekStartManila, getTodayManila } from '@/lib/week';
import { hasClassDays, isScheduledClassDay } from '@/lib/classDays';

let teacherDashboardCache = null;
const TEACHER_DASHBOARD_CACHE_MS = 120_000;

const activityStatus = (rate) => rate >= 80 ? "On Track" : rate >= 60 ? "Developing" : "At Risk";

const membersWithoutRecord = (rows, recordedMemberIds) => rows.filter((row) => !recordedMemberIds.has(row.member.id));

export function useTeacherDashboard(user, navigate) {
  const activeClassroomId = typeof window !== "undefined" ? window.localStorage.getItem(ACTIVE_TEACHER_CLASSROOM_KEY) : null;
  const initialCache = activeClassroomId && teacherDashboardCache?.userId === user?.id && teacherDashboardCache.classroomId === activeClassroomId && Date.now() - teacherDashboardCache.savedAt < TEACHER_DASHBOARD_CACHE_MS ? teacherDashboardCache.data : null;
  
  const [data, setData] = useState(initialCache);
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(!initialCache);
  const [attentionLoading, setAttentionLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [chartRange, setChartRange] = useState("week");
  const [anchorDate, setAnchorDate] = useState(() => getTodayManila());
  const [expandedAttentionClass, setExpandedAttentionClass] = useState(null);

  const load = useCallback(async () => {
    if (!user) return;
    setAttentionLoading(true);
    const classroom = await getTeacherClassroom(user.id);
    if (!classroom) { navigate('/teacher/onboarding'); return; }
    
    const [ds, teacherClasses, badgeDefinitions, scoreEditsResult] = await Promise.all([
      getClassroomDataset(classroom.id, [
        'groups','members','settings','terms','attendance','scores','activities',
        'assessments','logs','groupAccounts','badges','missionsLite','submissionsLite'
      ]),
      getTeacherClassrooms(user.id),
      db.entities.BadgeDefinition.filter({ classroom_id: classroom.id }),
      supabase.from('activity_score_edit_requests').select('*').eq('classroom_id', classroom.id).eq('status', 'pending'),
    ]);
    
    const { groups, members, settings, terms, attendance, scores, activities, assessments, logs, groupAccounts, missionsLite: missions, submissionsLite: submissions } = ds;
    const pendingAccounts = groupAccounts.filter((a) => !a.is_approved && !a.transferred_at);
    const term = terms.find((t) => t.is_active) || terms[0] || null;
    const weights = settings[0] || {};

    const pointsByMember = Object.fromEntries(members.map((member) => [member.id, computeParticipationPoints(member.id, logs)]));
    const maxPts = Math.max(...Object.values(pointsByMember), 1);
    const memberRows = members.map((m) => {
      const att = computeAttendanceRate(m.id, attendance, term);
      const act = computeActivityPct(m.id, scores, activities);
      const quiz = computeCategoryPct(m.id, assessments, "quiz", term);
      const exam = computeCategoryPct(m.id, assessments, "major_exam", term);
      const perf = computeCategoryPct(m.id, assessments, "performance_task", term);
      const pts = pointsByMember[m.id] || 0;
      const partNorm = (pts / maxPts) * 100;
      const categories = [
        { key: "attendance_rate", value: att.rate, count: att.count },
        { key: "activity_score_pct", value: act.pct, count: act.count },
        { key: "quiz_pct", value: quiz.pct, count: quiz.count },
        { key: "major_exam_pct", value: exam.pct, count: exam.count },
        { key: "performance_task_pct", value: perf.pct, count: perf.count },
        { key: "participation_normalized", value: partNorm, count: pts > 0 ? 1 : 0 },
      ];
      const cls = computeClassification(categories, weights);
      const group = groups.find((g) => g.id === m.group_id);
      return { member: m, group, att, act, quiz, exam, perf, pts, cls };
    });

    const groupRows = groups.map((g) => {
      const gm = memberRows.filter((r) => r.group?.id === g.id);
      const graded = gm.filter((r) => r.cls.total !== null);
      const avgTotal = graded.length > 0 ? graded.reduce((s, r) => s + r.cls.total, 0) / graded.length : null;
      const tag = avgTotal === null ? "Not enough data" : avgTotal >= 80 ? "On Track" : avgTotal >= 60 ? "Developing" : "At Risk";
      const color = avgTotal === null ? "sky" : avgTotal >= 80 ? "lime" : avgTotal >= 60 ? "sun" : "coral";
      return { group: g, avgTotal, tag, color, memberCount: gm.length };
    });

    const memberNames = Object.fromEntries(members.map((member) => [member.id, `${member.last_name}, ${member.first_name}`]));
    const dateMap = {};
    for (const a of attendance) {
      if (!dateMap[a.attendance_date]) dateMap[a.attendance_date] = { date: a.attendance_date, present: 0, absent: 0, presentNames: [], absentNames: [] };
      if (a.status === "present") { dateMap[a.attendance_date].present++; dateMap[a.attendance_date].presentNames.push(memberNames[a.group_member_id] || 'Student'); }
      else { dateMap[a.attendance_date].absent++; dateMap[a.attendance_date].absentNames.push(memberNames[a.group_member_id] || 'Student'); }
    }
    const trend = Object.values(dateMap).sort((a, b) => a.date.localeCompare(b.date));

    const groupActivity = groups.map((g) => {
      const gm = members.filter((m) => m.group_id === g.id);
      const breakdown = gm.map((member) => ({ name: memberNames[member.id], lastName: member.last_name || member.first_name || "Student", rate: Math.round(computeActivityPct(member.id, scores, activities).pct) }));
      const avg = breakdown.length > 0 ? breakdown.reduce((sum, member) => sum + member.rate, 0) / breakdown.length : 0;
      const studentsByStatus = ["On Track", "Developing", "At Risk"].map((status) => ({ status, students: breakdown.filter((member) => activityStatus(member.rate) === status) }));
      return { name: `G${g.group_number}`, avg: Math.round(avg), breakdown, studentsByStatus };
    });

    setPending(pendingAccounts);
    const snapshot = { classroom, term, weights, memberRows, groupRows, trend, groupActivity, groups, attendance, scores, activities, missions: missions || [], submissions: submissions || [], logs, badges: ds.badges || [], badgeDefinitions, scoreEdits: scoreEditsResult.data || [], attentionByClass: [] };
    teacherDashboardCache = { userId: user.id, classroomId: classroom.id, data: snapshot, savedAt: Date.now() };
    setData(snapshot);
    setLoading(false);

    Promise.all(teacherClasses.map(async (item) => {
      const source = item.id === classroom.id ? ds : await getClassroomDataset(item.id, ['members', 'attendance', 'groupAccounts']);
      const isClassToday = !hasClassDays(item.class_days) || isScheduledClassDay(new Date(`${getTodayManila()}T00:00:00Z`), item.class_days);
      const todayAttendance = source.attendance.filter((record) => record.attendance_date === getTodayManila());
      const attendanceByMember = Object.fromEntries(todayAttendance.map((record) => [record.group_member_id, record]));
      const needsAttendance = (isClassToday ? source.members : []).filter((member) => attendanceByMember[member.id]?.status !== 'present').map((member) => ({
        id: member.id,
        name: `${member.last_name}, ${member.first_name}`,
        status: attendanceByMember[member.id]?.status === 'absent' ? 'Absent' : 'No record',
      }));
      return { classroom: item, missingToday: needsAttendance.length, awaitingApproval: source.groupAccounts.filter((account) => !account.is_approved).length, needsAttendance, isClassToday };
    })).then((attentionByClass) => {
      setData((current) => {
        const next = current && ({ ...current, attentionByClass });
        if (next) teacherDashboardCache = { userId: user.id, classroomId: classroom.id, data: next, savedAt: Date.now() };
        return next;
      });
      setAttentionLoading(false);
    }).catch((error) => {
      console.warn("Cross-class attendance summary could not be loaded", error);
      setAttentionLoading(false);
    });
  }, [user, navigate]);

  useEffect(() => {
    let active = true;
    load().catch((error) => {
      console.error("Teacher dashboard could not be loaded", error);
      if (active) setLoading(false);
    });
    const refreshInPlace = () => { load().catch((error) => console.warn("Teacher dashboard refresh failed", error)); };
    window.addEventListener('uniclass-connection-restored', refreshInPlace);
    return () => {
      active = false;
      window.removeEventListener('uniclass-connection-restored', refreshInPlace);
    };
  }, [load]);

  const refresh = useCallback(() => {
    invalidateClassroomDataset();
    teacherDashboardCache = null;
    load();
  }, [load]);

  return {
    data,
    pending,
    loading,
    attentionLoading,
    filter,
    setFilter,
    chartRange,
    setChartRange,
    anchorDate,
    setAnchorDate,
    expandedAttentionClass,
    setExpandedAttentionClass,
    refresh,
  };
}