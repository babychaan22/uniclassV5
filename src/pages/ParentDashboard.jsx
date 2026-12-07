import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AlertCircle, Calendar, GraduationCap, Home, ShieldCheck, Star, Target, Trophy, Users } from 'lucide-react';
import AuthLayout from '@/components/AuthLayout';
import ClayButton from '@/components/ClayButton';
import ClayCard from '@/components/ClayCard';
import ClayChip from '@/components/ClayChip';
import { NovaAsset } from '@/components/visual/UIAsset';
import NovaEmptyState from '@/components/mascot/NovaEmptyState';
import NovaMessage from '@/components/NovaMessage';
import { supabase } from '@/api/supabaseClient';
import { formatMissionDeadline, isMissionLocked } from '@/lib/missionProgress';
import { getTodayManila, getWeekStartManila } from '@/lib/week';

const STATUS_LABELS = { present: 'Present', absent: 'Absent', late: 'Late', excused: 'Excused' };

function displayName(member) {
  return `${member.first_name || ''} ${member.last_name || ''}`.trim() || 'Student';
}

function percent(numerator, denominator) {
  return denominator > 0 ? Math.round((numerator / denominator) * 100) : null;
}

function missionScoreMaximum(mission) {
  if (!mission) return 0;
  if (!mission.formative_type || mission.formative_type === 'manual') return Number(mission.max_score || 0);
  try {
    const content = JSON.parse(mission.ai_content || '{}');
    if (mission.formative_type === 'drag_drop') return content.left?.length || Number(mission.max_score || 0);
    if (mission.formative_type === 'fill_in_blank') return (content.questions || []).reduce((total, question) => total + (String(question.prompt || '').match(/\{\{[^}]+\}\}/g)?.length || 0), 0) || Number(mission.max_score || 0);
    return content.questions?.length || Number(mission.max_score || 0);
  } catch {
    return Number(mission.max_score || 0);
  }
}

export default function ParentDashboard() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data: inviteData, error: inviteError } = await supabase.rpc('read_family_member_link', { p_share_token: token });
        if (inviteError) throw inviteError;
        if (!active) return;
        if (!inviteData?.member_id) throw new Error('Invalid family link');

        const memberId = inviteData.member_id;
        const classroomId = inviteData.classroom_id;

        const [
          { data: member, error: memberError },
          { data: classroom, error: classroomError },
          { data: group, error: groupError },
          { data: missions, error: missionsError },
          { data: submissions, error: submissionsError },
          { data: attendance, error: attendanceError },
          { data: activities, error: activitiesError },
          { data: scores, error: scoresError },
          { data: badges, error: badgesError },
          { data: badgeDefinitions, error: badgeDefinitionsError },
          { data: logs, error: logsError },
        ] = await Promise.all([
          supabase.from('group_member').select('*').eq('id', memberId).single(),
          supabase.from('classroom').select('*').eq('id', classroomId).single(),
          supabase.from('group').select('*').eq('id', inviteData.group_id).single(),
          supabase.from('mission').select('*').eq('classroom_id', classroomId),
          supabase.from('mission_submission').select('*').eq('group_member_id', memberId),
          supabase.from('attendance').select('*').eq('group_member_id', memberId).order('attendance_date', { ascending: false }),
          supabase.from('activity').select('*').eq('classroom_id', classroomId).order('activity_number', { ascending: true }),
          supabase.from('activity_score').select('*').eq('group_member_id', memberId).eq('is_absent', false),
          supabase.from('badge').select('*').eq('member_id', memberId),
          supabase.from('badge_definition').select('*').eq('classroom_id', classroomId),
          supabase.from('behaviour_log').select('*').eq('group_member_id', memberId).order('created_date', { ascending: false }).limit(50),
        ]);

        if (memberError) throw memberError;
        if (classroomError) throw classroomError;
        if (!active) return;

        const publishedMissions = (missions || []).filter((m) => m.is_active && (m.approval_status === 'approved' || !m.approval_status));
        const missionById = new Map((missions || []).map((m) => [m.id, m]));
        const activityById = new Map((activities || []).map((a) => [a.id, a]));
        const definitionsById = new Map((badgeDefinitions || []).map((d) => [d.id, d]));

        const today = getTodayManila();
        const weekStart = getWeekStartManila(new Date(`${today}T12:00:00+08:00`));
        const weekEndDate = new Date(`${weekStart}T12:00:00+08:00`);
        weekEndDate.setDate(weekEndDate.getDate() + 6);
        const weekEnd = weekEndDate.toISOString().slice(0, 10);

        const inWeek = (value) => {
          const day = String(value || '').slice(0, 10);
          return day >= weekStart && day <= weekEnd;
        };

        const attendanceThisWeek = (attendance || []).filter((a) => inWeek(a.attendance_date));
        const attendanceRate = percent(attendanceThisWeek.filter((a) => a.status === 'present').length, attendanceThisWeek.length);

        const scoresThisWeek = (scores || []).filter((s) => {
          const act = activityById.get(s.activity_id);
          return act && inWeek(act.created_date || s.created_date);
        });
        const earned = scoresThisWeek.reduce((t, s) => t + Number(s.score || 0), 0);
        const possible = scoresThisWeek.reduce((t, s) => t + Number(activityById.get(s.activity_id)?.max_score || 0), 0);
        const activityRate = percent(earned, possible);

        const missionSubmissions = (submissions || []).filter((s) => inWeek(s.created_date));
        const teacherMissionSubmissions = missionSubmissions.filter((s) => missionById.get(s.mission_id)?.mission_source !== 'daily_foundation');
        const missionEarned = teacherMissionSubmissions.reduce((t, s) => {
          const max = missionScoreMaximum(missionById.get(s.mission_id));
          return t + Math.min(Math.max(0, Number(s.score || 0)), max);
        }, 0);
        const missionPossible = teacherMissionSubmissions.reduce((t, s) => t + missionScoreMaximum(missionById.get(s.mission_id)), 0);
        const missionMastery = percent(missionEarned, missionPossible);

        const currentMissions = publishedMissions.filter((m) => !isMissionLocked(m));
        const completedMissionIds = new Set(missionSubmissions.map((s) => s.mission_id));
        const currentWithProgress = currentMissions.map((m) => {
          const sub = missionSubmissions.find((s) => s.mission_id === m.id);
          const isAi = m.formative_type && m.formative_type !== 'manual';
          let questionMax = m.max_score;
          if (isAi && m.ai_content) {
            try {
              const parsed = JSON.parse(m.ai_content);
              if (isAi && m.formative_type !== 'drag_drop' && m.formative_type !== 'fill_in_blank') questionMax = parsed.questions?.length || m.max_score;
              else if (m.formative_type === 'fill_in_blank') questionMax = (parsed.questions || []).reduce((total, q) => total + (String(q.prompt || '').match(/\{\{[^}]+\}\}/g)?.length || 0), 0) || m.max_score;
              else if (m.formative_type === 'drag_drop') questionMax = (parsed.left || []).length || m.max_score;
            } catch {}
          }
          return { ...m, sub, questionMax, isComplete: sub != null };
        });

        const approvedBadges = (badges || []).filter((b) => b.approval_status === 'approved').map((b) => {
          const def = definitionsById.get(b.badge_definition_id);
          return { ...b, name: def?.title || b.badge_type?.replaceAll('_', ' ') || 'Achievement', icon: def?.icon || '🏅', earnedOn: b.reviewed_at || b.created_date };
        });

        const personalPoints = (logs || []).filter((l) => inWeek(l.created_date)).reduce((t, l) => t + Math.max(0, Number(l.points_awarded || 0)), 0);

        setData({
          member,
          classroom,
          group,
          currentMissions: currentWithProgress,
          completedMissions: currentWithProgress.filter((m) => m.isComplete),
          pendingMissions: currentWithProgress.filter((m) => !m.isComplete),
          attendance: attendanceThisWeek,
          attendanceRate,
          scores: scoresThisWeek,
          activityRate,
          missionSubmissions: teacherMissionSubmissions,
          missionMastery,
          badges: approvedBadges,
          personalPoints,
          weekStart,
          weekEnd,
        });
      } catch (err) {
        if (active) setError(err.message || 'Could not load student data');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [token, navigate]);

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-clay-purple border-t-transparent" /></div>;

  if (error) {
    return (
      <AuthLayout icon={AlertCircle} title="Unable to load dashboard" subtitle="This family link could not be opened">
        <p className="text-center text-sm text-ink/60">{error} Ask the teacher for a fresh family link.</p>
      </AuthLayout>
    );
  }

  if (!data) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-clay-purple border-t-transparent" /></div>;

  const { member, classroom, group, currentMissions, completedMissions, pendingMissions, attendance, attendanceRate, activityRate, missionMastery, badges, personalPoints, weekStart, weekEnd } = data;

  return (
    <AuthLayout icon={Home} title={`${displayName(member)}'s learning dashboard`} subtitle={`${classroom.grade_level} · ${classroom.section} · Group ${group?.group_number || '—'} · ${weekStart} to ${weekEnd}`}>
      <NovaMessage variant="dashboard" tone="violet" title="A window into their learning">This read-only view shows progress for the current week. No account needed — just the family link.</NovaMessage>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ClayCard color="sky" className="p-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center"><Calendar className="h-6 w-6" /></div>
            <div>
              <p className="font-mono text-3xl font-extrabold">{attendanceRate === null ? '—' : `${attendanceRate}%`}</p>
              <p className="font-display text-xs text-white/80">Attendance this week</p>
            </div>
          </div>
        </ClayCard>
        <ClayCard color="purple" className="p-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center"><Target className="h-6 w-6" /></div>
            <div>
              <p className="font-mono text-3xl font-extrabold">{activityRate === null ? '—' : `${activityRate}%`}</p>
              <p className="font-display text-xs text-white/80">Activity work</p>
            </div>
          </div>
        </ClayCard>
        <ClayCard color="sun" className="p-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center"><GraduationCap className="h-6 w-6" /></div>
            <div>
              <p className="font-mono text-3xl font-extrabold">{missionMastery === null ? '—' : `${missionMastery}%`}</p>
              <p className="font-display text-xs text-white/80">Mission mastery</p>
            </div>
          </div>
        </ClayCard>
        <ClayCard color="lime" className="p-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center"><Star className="h-6 w-6" /></div>
            <div>
              <p className="font-mono text-3xl font-extrabold">{personalPoints}</p>
              <p className="font-display text-xs text-white/80">Class points</p>
            </div>
          </div>
        </ClayCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <ClayCard className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-bold text-lg flex items-center gap-2"><Target className="h-5 w-5" /> This week's missions</h2>
              <span className="font-mono text-sm">{completedMissions.length}/{currentMissions.length} complete</span>
            </div>
            {currentMissions.length === 0 ? (
              <NovaEmptyState variant="teacher" title="No active missions" description="Teacher-assigned missions will appear here when available." />
            ) : (
              <div className="space-y-2">
                {pendingMissions.map((m) => (
                  <div key={m.id} className="rounded-xl border-2 border-clay-purple/20 bg-clay-purple/10 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display font-bold">{m.title}</p>
                        {m.description && <p className="text-xs text-ink/60 mt-0.5">{m.description}</p>}
                        <div className="flex flex-wrap gap-2 mt-2">
                          <ClayChip color="sun">+{m.xp_reward} XP</ClayChip>
                          <ClayChip color="purple">/{m.questionMax} questions</ClayChip>
                          {formatMissionDeadline(m) && <ClayChip color="sky">Due {formatMissionDeadline(m)}</ClayChip>}
                          {m.formative_type && m.formative_type !== 'manual' && <ClayChip color="purple">{m.formative_type.replace('_', ' ')}</ClayChip>}
                        </div>
                      </div>
                      <ClayChip color="sun">To do</ClayChip>
                    </div>
                  </div>
                ))}
                {completedMissions.map((m) => (
                  <div key={m.id} className="rounded-xl border-2 border-clay-lime/30 bg-clay-lime/10 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display font-bold">{m.title}</p>
                        <div className="flex flex-wrap gap-2 mt-2">
                          <ClayChip color="sun">+{m.xp_reward} XP</ClayChip>
                          <ClayChip color="purple">/{m.questionMax} questions</ClayChip>
                          {m.formative_type && m.formative_type !== 'manual' && <ClayChip color="purple">{m.formative_type.replace('_', ' ')}</ClayChip>}
                        </div>
                        <div className="mt-2 flex items-center gap-2 text-xs">
                          <span className="font-mono">{m.sub.score}/{m.questionMax}</span>
                          <ClayChip color="lime">{m.sub.xp_earned} XP earned</ClayChip>
                        </div>
                      </div>
                      <ClayChip color="lime">Complete</ClayChip>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ClayCard>

          {attendance.length > 0 && (
            <ClayCard className="p-4">
              <h2 className="font-display font-bold text-lg mb-3 flex items-center gap-2"><Calendar className="h-5 w-5" /> Attendance this week</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-ink/50 border-b border-ink/10">
                      <th className="pb-2">Date</th>
                      <th className="pb-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendance.slice(0, 10).map((a) => (
                      <tr key={a.id} className="border-b border-ink/10 last:border-0">
                        <td className="py-2 font-mono">{new Date(a.attendance_date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</td>
                        <td className="py-2">
                          <ClayChip color={a.status === 'present' ? 'lime' : a.status === 'late' ? 'sun' : a.status === 'excused' ? 'sky' : 'coral'}>{STATUS_LABELS[a.status] || a.status}</ClayChip>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ClayCard>
          )}

          <ClayCard className="p-4">
            <h2 className="font-display font-bold text-lg mb-3 flex items-center gap-2"><Trophy className="h-5 w-5" /> Achievements</h2>
            {badges.length === 0 ? (
              <NovaEmptyState variant="idea" title="No badges yet" description="Earned badges will appear here." />
            ) : (
              <div className="flex flex-wrap gap-2">
                {badges.map((b) => (
                  <div key={b.id} className="inline-flex items-center gap-2 rounded-lg border border-clay-sun/35 bg-clay-sun/15 px-3 py-2">
                    <span role="img" aria-label={b.name} className="text-lg">{b.icon}</span>
                    <div>
                      <p className="font-display font-bold text-sm">{b.name}</p>
                      <p className="text-[10px] text-ink/60">Earned {new Date(b.earnedOn).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ClayCard>
        </div>

        <aside className="space-y-4">
          <ClayCard color="purple" className="p-4">
            <div className="flex items-center gap-3">
              <div className="h-16 w-16 rounded-full bg-white/20 flex items-center justify-center"><NovaAsset pose="wave" className="h-12 w-12" /></div>
              <div className="text-white">
                <p className="font-display font-bold text-xl">{displayName(member)}</p>
                <p className="text-xs text-white/70">{classroom.grade_level} · {classroom.section}</p>
                {group && <p className="text-xs text-white/70">Group {group.group_number}</p>}
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-white/20">
              <p className="text-xs text-white/60">Current week</p>
              <p className="font-mono text-sm">{weekStart} – {weekEnd}</p>
            </div>
          </ClayCard>

          <ClayCard className="p-4">
            <h3 className="font-display font-bold mb-3 flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Privacy note</h3>
            <p className="text-xs text-ink/60 leading-relaxed">
              This dashboard is read-only and shows only {displayName(member)}'s learning data for the current week.
              No account settings, private messages, or other students' information are accessible.
              <br /><br />
              Data refreshes when the teacher shares a new family link.
            </p>
          </ClayCard>

          <ClayCard className="p-4">
            <h3 className="font-display font-bold mb-3 flex items-center gap-2"><Users className="h-4 w-4" /> Need help?</h3>
            <p className="text-xs text-ink/60 leading-relaxed mb-3">
              If you notice {displayName(member).split(' ')[0]} needs support with a specific topic, use the reply link or QR code the teacher provided to send a message directly to the teacher.
            </p>
            <ClayButton color="purple" size="sm" className="w-full" onClick={() => navigate(`/family/${token}`)}>
              Go to family reply page
            </ClayButton>
          </ClayCard>
        </aside>
      </div>
    </AuthLayout>
  );
}