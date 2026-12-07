import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  joinClassroom,
  createClassroom,
  deleteClassroom,
  removeStudentFromClass,
  removeRosterMember,
  setGroupRepresentative,
  ensureGroupActivity,
  submitGroupActivityScores,
  createGeneralQrBatch,
  recordActivityEvidence,
  ensureDailyPowerUp,
  powerUpAppliesToClassroom,
  generatePendingPowerUps,
  setMissionApproval,
  approvePowerUpForAllClasses,
  updateMission,
  requestActivityScoreEdit,
  reviewActivityScoreEdit,
  lookupClassroomByJoinCode,
  submitMission,
  getMissionSubmissionReview,
  startMissionRetry,
  claimBadgeDefinition,
  redeemReward,
  redeemMissionPoints,
  getPersonalRewardDashboard,
  claimPersonalReward,
  equipPersonalReward,
  unlockStyleChoice,
  applyStyleChoice,
  correctParticipationRecipient,
  transferStudentRecord,
  transferStudentRecords,
  archiveMission,
  awardParticipationPoints,
  applyBehaviorPenalty,
  voidParticipationEntry,
  reviewBadgeClaim,
  reviewRewardRedemption,
  completeLearningReview,
  sendStudentReminder,
} from '@/lib/secureActions';

const invalidateAll = () => { };

export function useJoinClassroom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: joinClassroom,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['classrooms'] });
      queryClient.invalidateQueries({ queryKey: ['teacherClassrooms'] });
    },
  });
}

export function useCreateClassroom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createClassroom,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['classrooms'] });
      queryClient.invalidateQueries({ queryKey: ['teacherClassrooms'] });
    },
  });
}

export function useDeleteClassroom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteClassroom,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['classrooms'] });
      queryClient.invalidateQueries({ queryKey: ['teacherClassrooms'] });
    },
  });
}

export function useRemoveStudentFromClass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: removeStudentFromClass,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groupAccounts'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useRemoveRosterMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: removeRosterMember,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groupMembers'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useSetGroupRepresentative() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: setGroupRepresentative,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groupAccounts'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useEnsureGroupActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ classroomId, groupId, activityNumber, maxScore }) => ensureGroupActivity(classroomId, groupId, activityNumber, maxScore),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useSubmitGroupActivityScores() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ activityId, scores }) => submitGroupActivityScores(activityId, scores),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activityScores'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useCreateGeneralQrBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ qrType, basePoints, batchSize }) => createGeneralQrBatch(qrType, basePoints, batchSize),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['qrCodes'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useRecordActivityEvidence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ activityId, groupMemberId, storagePath, originalName, fileSize, mimeType }) =>
      recordActivityEvidence(activityId, groupMemberId, storagePath, originalName, fileSize, mimeType),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activityEvidence'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useEnsureDailyPowerUp() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ensureDailyPowerUp,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['missions'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function usePowerUpAppliesToClassroom() {
  return useMutation({
    mutationFn: powerUpAppliesToClassroom,
  });
}

export function useGeneratePendingPowerUps() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: generatePendingPowerUps,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['missions'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useSetMissionApproval() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ missionId, status, classroomId }) => setMissionApproval(missionId, status, classroomId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['missions'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useApprovePowerUpForAllClasses() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: approvePowerUpForAllClasses,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['missions'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useUpdateMission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ missionId, patch }) => updateMission(missionId, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['missions'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useRequestActivityScoreEdit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ activityScoreId, proposedScore, evidenceId }) => requestActivityScoreEdit(activityScoreId, proposedScore, evidenceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activityScoreEditRequests'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useReviewActivityScoreEdit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, approve }) => reviewActivityScoreEdit(requestId, approve),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activityScoreEditRequests'] });
      queryClient.invalidateQueries({ queryKey: ['activityScores'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useLookupClassroomByJoinCode() {
  return useMutation({
    mutationFn: lookupClassroomByJoinCode,
  });
}

export function useSubmitMission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: submitMission,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['missionSubmissions'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useGetMissionSubmissionReview() {
  return useMutation({
    mutationFn: ({ missionId, groupId, retryAttemptId }) => getMissionSubmissionReview(missionId, groupId, retryAttemptId),
  });
}

export function useStartMissionRetry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ missionId, groupId }) => startMissionRetry(missionId, groupId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['missionSubmissions'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useClaimBadgeDefinition() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ definitionId, groupId, memberId }) => claimBadgeDefinition(definitionId, groupId, memberId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['badges'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useRedeemReward() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ rewardId, classroomId }) => redeemReward(rewardId, classroomId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rewardRedemptions'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useRedeemMissionPoints() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ amount, classroomId }) => redeemMissionPoints(amount, classroomId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personalRewards'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useGetPersonalRewardDashboard() {
  return useMutation({
    mutationFn: getPersonalRewardDashboard,
  });
}

export function useClaimPersonalReward() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ rewardId, classroomId }) => claimPersonalReward(rewardId, classroomId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personalRewards'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useEquipPersonalReward() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: equipPersonalReward,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personalRewards'] });
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
    },
  });
}

export function useUnlockStyleChoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ choiceType, classroomId }) => unlockStyleChoice(choiceType, classroomId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personalRewards'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useApplyStyleChoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ claimId, assetKey }) => applyStyleChoice(claimId, assetKey),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personalRewards'] });
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
    },
  });
}

export function useCorrectParticipationRecipient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ sourceLogId, targetMemberId }) => correctParticipationRecipient(sourceLogId, targetMemberId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['participationLogs'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useTransferStudentRecord() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ sourceMemberId, targetMemberId, note }) => transferStudentRecord(sourceMemberId, targetMemberId, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groupMembers'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useTransferStudentRecords() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ sourceMemberIds, targetMemberId, note }) => transferStudentRecords(sourceMemberIds, targetMemberId, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groupMembers'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useArchiveMission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ missionId, archived }) => archiveMission(missionId, archived),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['missions'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useAwardParticipationPoints() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, points, memberId, note }) => awardParticipationPoints(groupId, points, memberId, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['participationLogs'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useApplyBehaviorPenalty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, points, note }) => applyBehaviorPenalty(groupId, points, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['participationLogs'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useVoidParticipationEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ logId, reason }) => voidParticipationEntry(logId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['participationLogs'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useReviewBadgeClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ badgeId, approve }) => reviewBadgeClaim(badgeId, approve),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['badges'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useReviewRewardRedemption() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ redemptionId, approve }) => reviewRewardRedemption(redemptionId, approve),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rewardRedemptions'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useCompleteLearningReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reviewId, correct }) => completeLearningReview(reviewId, correct),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['learningReviews'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}

export function useSendStudentReminder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendStudentReminder,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['classroomDataset'] });
    },
  });
}