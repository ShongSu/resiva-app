export { countFullDaysAbroad, normalizeDays } from './days';
export {
  findArchivedNewParticipants,
  findRangeOverlap,
  findStatusGaps,
  rangesOverlap,
  type DateRangeLike,
  type ParticipantSpec,
  type StatusGap,
} from './dateRanges';
export { evaluatePrResidency, findPrStartDate, firstFiveYearsEndDate } from './prResidency';
export {
  evaluateCitizenshipResidency,
  formatHalfDays,
  isManualReview,
} from './citizenshipResidency';
export {
  evaluateOasResidence,
  OAS_FORTY_YEARS,
  OAS_LONG_ABSENCE_DAYS,
  OAS_SOURCE_LINKS,
  OAS_STAT_VERSION,
  OAS_TEN_YEARS,
  OAS_TWENTY_YEARS,
  type LongAbsence,
  type OasBirthdayYear,
  type OasBirthdayYearOutcome,
  type OasComputedResult,
  type OasMissingBirthDateResult,
  type OasResidenceInput,
  type OasResidenceResult,
  type OasUnderEighteenResult,
} from './oasResidence';
export { decide, type DecideInput } from './decide';
export {
  comparePlan,
  findEarliestMetDate,
  findLatestReturnDate,
  missingInfoForCell,
  planScenario,
  preparePlan,
  type PlanContext,
} from './planner';
export {
  scanWindow,
  type ExcludedReason,
  type ScanOptions,
  type ScanResult,
  type ScanRule,
} from './scan';
export {
  clipPlannedToFuture,
  summarizeDays,
  type DayCountsByStatus,
  type DaySummary,
} from './calendar';
export {
  buildReportFacts,
  type ReportFacts,
  type ReportRule,
  type ReportRuleResult,
  type ReportTripRow,
} from './report';
export {
  BACKUP_REMINDER_FREQUENCIES,
  DEFAULT_BACKUP_REMINDER_DAYS,
  isBackupReminderDue,
  type BackupReminderSettings,
} from './backupReminder';
export { findTripOverlap, tripsOverlap, type TripCandidate, type TripDates } from './overlap';
export {
  computeOriginalShared,
  computeTripBasis,
  findTripParticipantIssues,
  planTripChange,
  toTripChangePreview,
  tripIssuesErrorCode,
  type OtherParticipation,
  type ParticipantToCheck,
  type PlannableTripChange,
  type TripChangePlan,
  type TripDeletePlan,
  type TripPlanContext,
  type TripUpdatePlan,
} from './tripPlan';
export {
  CITIZENSHIP_PRE_PR_CAP_HALF_DAYS,
  CITIZENSHIP_RULE_VERSION,
  CITIZENSHIP_TARGET_DAYS,
  CITIZENSHIP_TARGET_HALF_DAYS,
  isOfficialUrl,
  listRuleDefinitions,
  PR_RULE_ID,
  PR_RULE_VERSION,
  PR_TARGET_DAYS,
  sourceRefs,
} from './rules';
