import { useEffect, useState, useCallback } from 'react';
import { db } from '@/api/supabaseClient';
import { supabase } from '@/api/supabaseClient';
import { ACTIVE_CLASSROOM_KEY, getActiveStudentAccount } from '@/lib/studentContext';
import { computeAttendanceStreak, computeActivityPct, computeParticipationPoints, computeEngagementStreak } from '@/lib/stats';
import { getTodayManila, getWeekStartManila, isDateInRange } from '@/lib/week';
import { hasClassDays, isScheduledClassDay } from '@/lib/classDays';
import { getDailyMotivationQuote } from '@/lib/dailyQuote';
import { getPersonalRewardDashboard } from '@/lib/secureActions';

let studentDashboardCache = null;
const STUDENT_DASHBOARD_CACHE_MS = 30_000;

function missionEstimate(mission) {
  try {
    const content = JSON.parse(mission?.ai_content || "{}");
    return Number(content.estimated_minutes || 0) || null;
  } catch {
    return null;
  }
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function periodFor(range, anchorDate, term) {
  if (range === "term") {
    if (term?.start_date && term?.end_date) return { start: term.start_date, end: term.end_date, label: term.term_label || "this term" };
    const day = anchorDate || getTodayManila();
    return { start: day, end: day, label: "selected day" };
  }
  const anchor = new Date(`${anchorDate || getTodayManila()}T12:00:00Z`);
  if (range === "month") {
    const start = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1));
    const end = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0));
    return { start: isoDate(start), end: isoDate(end), label: anchor.toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" }) };
  }
  const start = getWeekStartManila(anchor);
  const end = new Date(`${start}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 6);
  return { start, end: isoDate(end), label: `week of ${new Date(`${start}T12:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })}` };
}

function recordDate(record) {
  return String(record?.attendance_date || record?.auto_daily_date || record?.created_date || "").slice(0, 10);
}

export function useStudentDashboard(user, navigate) {
  const activeClassroomId = typeof window !== "undefined" ? window.localStorage.getItem(ACTIVE_CLASSROOM_KEY) : null;
  const initialCache = activeClassroomId && studentDashboardCache?.userId === user?.id && studentDashboardCache.classroomId === activeClassroomId && Date.now() - studentDashboardCache.savedAt < STUDENT_DASHBOARD_CACHE_MS ? studentDashboardCache.data : null;
  
  const [data, setData] = useState(initialCache);
  const [loading, setLoading] = useState(!initialCache);
  const [loadError, setLoadError] = useState("");
  const [range, setRange] = useState("week");
  const [anchorDate, setAnchorDate] = useState(() => getTodayManila());

  const load = useCallback(async () => {
    if (!user) return;
    setLoadError("");
    const account = await getActiveStudentAccount(user.id);
    if (!account) { navigate('/student/onboarding'); return; }
    const group = await db.entities.Group.get(account.group_id);
    const classroomId = group.classroom_id;

    const immediate = {
      account, group, classroom: {}, members: [], attendance: [], scores: [], activities: [], logs: [],
      badges: [], badgeDefinitions: [], terms: [], memberCards: [],
      groupLeaderboard: [{ group: { id: group.id, group_number: group.group_number }, points: 0 }],
      indLeaderboard: [], personalStreak: 0, myAvatarKey: user?.avatar_key || null,
      missions: [], missionSubmissions: [], announcements: [], personalReward: null,
    };
    studentDashboardCache = { userId: user.id, classroomId, data: immediate, savedAt: Date.now() };
    setData(immediate);
    setLoading(false);

    const [classroom, members, terms, rankResult] = await Promise.all([
      db.entities.Classroom.get(classroomId),
      db.entities.GroupMember.filter({ group_id: group.id, is_transferred: false }),
      db.entities.GradingTerm.filter({ classroom_id: classroomId }),
      supabase.rpc('get_classroom_group_leaderboard', { p_classroom_id: classroomId }),
    ]);
    if (rankResult.error) throw rankResult.error;

    const groupLeaderboard = (rankResult.data || []).map((row) => ({ group: { id: row.group_id, group_number: row.group_number }, points: Number(row.points || 0) }))
      .sort((a, b) => b.points - a.points);
    setData((current) => {
      const next = { ...current, classroom, members, terms, groupLeaderboard };
      studentDashboardCache = { userId: user.id, classroomId, data: next, savedAt: Date.now() };
      return next;
    });

    Promise.all([
      db.entities.Attendance.listAll({ group_id: group.id }, { columns: 'group_member_id,status,attendance_date' }),
      db.entities.ActivityScore.listAll({ group_id: group.id }, { columns: 'group_member_id,activity_id,score,is_absent,created_date' }),
      db.entities.Activity.listAll({ classroom_id: classroomId }, { columns: 'id,title,max_score,is_published,deadline,created_date' }),
      db.entities.ParticipationLog.listAll({ group_id: group.id }, { columns: 'group_member_id,points_awarded,event_type,created_date' }),
      db.entities.MissionSubmission.listAll({ group_id: group.id }, { columns: 'mission_id,group_id,group_member_id,created_date' }),
      supabase.rpc('get_classroom_student_avatars', { p_classroom_id: classroomId }),
    ]).then(([attendance, scores, activities, logs, missionSubmissions, avatarResult]) => {
      const avatarKeys = new Map((avatarResult.data || []).map((row) => [row.group_member_id, row.avatar_key]));
      const nameEffects = new Map((avatarResult.data || []).map((row) => [row.group_member_id, row.name_effect || "opaque-ink"]));
      const memberCards = members.map((member) => {
        const streak = computeAttendanceStreak(member.id, attendance, classroom?.class_days);
        const act = computeActivityPct(member.id, scores, activities);
        const points = computeParticipationPoints(member.id, logs);
        return { member, streak, activityPct: act.pct, points, avatarKey: avatarKeys.get(member.id), nameEffect: nameEffects.get(member.id) };
      });
      const indLeaderboard = members
        .map((member) => ({ member, points: computeParticipationPoints(member.id, logs), avatarKey: avatarKeys.get(member.id) }))
        .sort((left, right) => right.points - left.points)
        .slice(0, 10);
      const personalStreak = computeEngagementStreak(account.group_member_id, attendance, scores, getTodayManila(), classroom?.class_days, missionSubmissions);
      setData((current) => {
        const next = current && { ...current, attendance, scores, activities, logs, missionSubmissions, memberCards, indLeaderboard, personalStreak, myAvatarKey: avatarKeys.get(account.group_member_id) || user?.avatar_key || null };
        if (next) studentDashboardCache = { userId: user.id, classroomId, data: next, savedAt: Date.now() };
        return next;
      });
    }).catch((error) => console.warn('Dashboard progress data could not be loaded', error));

    Promise.all([
      db.entities.Announcement.filter({ classroom_id: classroomId, is_pinned: true }),
      supabase.rpc('get_student_missions', { p_classroom_id: classroomId }),
      db.entities.Badge.filter({ classroom_id: classroomId }),
      db.entities.BadgeDefinition.filter({ classroom_id: classroomId }),
      getPersonalRewardDashboard(classroomId),
    ]).then(([announcements, missions, badges, badgeDefinitions, personalReward]) => {
      setData((current) => {
        const next = current && ({
          ...current,
          badges,
          badgeDefinitions,
          missions: missions.data || [],
          announcements: announcements.sort((a, b) => (b.created_date || "").localeCompare(a.created_date || "")),
          personalReward,
        });
        if (next) studentDashboardCache = { userId: user.id, classroomId, data: next, savedAt: Date.now() };
        return next;
      });
    }).catch((error) => console.warn("Dashboard extras could not be loaded", error));
  }, [user, navigate]);

  useEffect(() => {
    let active = true;
    load().catch((error) => {
      console.error("Student dashboard could not be loaded", error);
      if (active) {
        setLoadError(error?.message || "Your dashboard could not be loaded yet.");
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [load]);

  const refresh = useCallback(() => {
    studentDashboardCache = null;
    load();
  }, [load]);

  return {
    data,
    loading,
    loadError,
    range,
    setRange,
    anchorDate,
    setAnchorDate,
    refresh,
  };
}