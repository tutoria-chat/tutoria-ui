// Core API Types for Tutoria Platform
// IMPORTANT: All properties use camelCase to match C# API JSON serialization

// Multi-Tenancy Types
export interface UserUniversity {
  id: number;
  name: string;
  code: string;
  joinedAt: string;
}

export interface UserSearchResult {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  userType: string;
  isActive: boolean;
  universities: UserUniversity[];
}

// User Authentication Types
export interface User {
  id: number; // Maps to userId from backend
  username?: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: UserRole; // 'super_admin', 'manager', 'tutor', 'platform_coordinator', 'professor', or 'student' - RECOMMENDED: Use this field
  role: UserRole; // @deprecated Alias for userType (for backwards compatibility). Prefer using userType instead.
  isActive: boolean;
  universityId?: number; // Active university ID
  universities?: UserUniversity[]; // All universities the user belongs to (multi-tenancy)
  isAdmin?: boolean; // Only for professors: true = admin professor, false = regular professor
  governmentId?: string; // CPF (Brazil), SSN (US), etc.
  externalId?: string; // Student registration ID, employee ID, etc.
  birthdate?: string; // ISO date string
  assignedCourses?: number[]; // For professors: list of course IDs they're assigned to
  permissions?: string[]; // Effective permissions from backend (role defaults + extras)
  extraPermissions?: string[]; // Only the extra permissions (for UI editing)
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | null;
  themePreference?: string; // 'system' | 'light' | 'dark'
  languagePreference?: string; // 'pt-br' | 'en' | 'es'
  /** Set while a manager or super admin uses "Entrar como" as this user. */
  impersonator?: { id: number; name: string } | null;
}

export type UserRole = 'super_admin' | 'manager' | 'tutor' | 'platform_coordinator' | 'professor' | 'student';

// Backend UserResponse type (matches API schema)
export interface UserResponse {
  userId: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: UserRole;
  isActive: boolean;
  isAdmin?: boolean;
  universityId?: number;
  universityName?: string; // Included when joined with university table
  universities?: UserUniversity[]; // All universities the user belongs to (multi-tenancy)
  governmentId?: string;
  externalId?: string;
  birthdate?: string;
  studentCourseIds?: number[]; // For students
  professorCourseIds?: number[]; // For professors
  permissions?: string[]; // Effective permissions (role defaults + extras)
  extraPermissions?: string[]; // Only the extra permissions
  languagePreference?: string;
  themePreference?: string;
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string | null;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken?: string;
  tokenType: string;
  expiresIn?: number;
  // Minimal user info from login response
  userId?: number;
  username?: string;
  userType?: UserRole;
}

export interface AuthResult {
  success: boolean;
  user: User;
  token?: string;
}

// Invitation Types
export interface InvitationResponse {
  id: number;
  email: string;
  userType: string;
  universityName?: string;
  expiresAt: string;
  status: string;
}

export interface InvitationDetailsResponse {
  email: string;
  userType: string;
  universityName?: string;
  universityCode?: string;
  status: string;
  isExpired: boolean;
}

export interface BulkInviteResult {
  invited: Array<{ email: string; message: string }>;
  added: Array<{ email: string; userId: number; name: string; message: string }>;
  alreadyMembers: Array<{ email: string; userId: number; name: string }>;
  errors: Array<{ email: string; message: string }>;
}

// University Types
/** "university" = under MEC/CNE; "corporate" = internal company training outside MEC. */
export type InstitutionType = 'university' | 'corporate';
/** "feedback" = AI never suggests a grade (required for MEC/CNE); "score" = corporate only. */
export type GradingMode = 'feedback' | 'score';

/** Corrections (pricing v3): 1 correction = one student's whole test; per-test attempt limits by mode. */
export type CorrectionSource = 'moodle' | 'dashboard' | 'provas';

export interface CorrectionLimits {
  perDay: number;
  total: number;
}

/** Active Licensed contract with corrections; null otherwise. */
export interface CorrectionBalance {
  contractId: number;
  included: number;
  topUps: number;
  used: number;
  left: number;
}

export interface CorrectionQuiz {
  source: CorrectionSource;
  quizKey: string;
  courseId: number | null;
  courseName: string | null;
  /** Moodle quiz cmid, or "exam:{id}" for Provas. */
  quizRef: string | null;
  tests: number;
  unitsUsed: number;
  testsAtLimit: number;
  lastAnalysedAt: string | null;
}

export interface CorrectionOverview {
  pricingMode: PricingMode | null;
  limits: CorrectionLimits;
  balance: CorrectionBalance | null;
  quizzes: CorrectionQuiz[];
}

export interface CorrectionTest {
  attemptKey: string;
  student: string | null;
  analysesToday: number;
  analysesTotal: number;
  unitConsumed: boolean;
  lastAnalysedAt: string | null;
  availableAt: string | null;
  atLimit: boolean;
  resetCount: number;
  lastResetAt: string | null;
}

export interface CorrectionTests {
  pricingMode: PricingMode | null;
  limits: CorrectionLimits;
  balance: CorrectionBalance | null;
  tests: CorrectionTest[];
}

/** The institution's contract usage (GET api/universities/{id}/usage): counts only, no formula. */
export type UsageAlertCode =
  | 'corrections_low'
  | 'corrections_very_low'
  | 'corrections_empty'
  | 'students_over_contract'
  | 'pool_low'
  | 'pool_very_low'
  | 'pool_full';

export interface UniversityUsage {
  universityId: number;
  pricingMode: PricingMode | null;
  contract: {
    startsAt: string;
    endsAt: string;
    lengthMonths: number;
    chatOnlyStudents: number;
    bothStudents: number;
    gradingOnlyStudents: number;
    priceChatOnly: number;
    priceBoth: number;
    priceGradingOnly: number;
    monthlyTotal: number;
  } | null;
  chat: {
    month: string;
    dailyLimit: number;
    messageLimitPerStudent: number | null;
    capScope: MessageCapScope | null;
    studentsUsing: number;
    studentsContracted: number | null;
    studentsAtLimit: number | null;
    poolSize: number | null;
    poolUsed: number | null;
    renewsOn: string;
  };
  corrections: {
    limits: CorrectionLimits;
    maxOpenQuestions: number;
    balance: { total: number; used: number; left: number } | null;
    runOutDate: string | null;
    runsOutAfterEnd: boolean;
  };
  /** Banner codes, most urgent first. */
  alerts: UsageAlertCode[];
}

/** What an upload did with the corrections (POST api/grading-jobs). */
export interface CorrectionRunSummary {
  testsAnalysed: number;
  newCorrections: number;
  regrades: number;
  answersOverQuestionLimit: number;
  maxOpenQuestions: number;
  balanceLeft: number | null;
  skipped: Array<{ attempt: string; student: string; reason: string; availableAt: string | null }>;
}

/**
 * The five safeguards an education institution (under MEC) attests before score
 * mode (guarded score, CNE/CP 1/2026). All must be true; name/role = the person
 * at the institution who answers for it.
 */
export interface ScoreAttestationItems {
  impactAssessment: boolean;
  dataProtectionReport: boolean;
  studentsInformed: boolean;
  contestChannel: boolean;
  humanDecision: boolean;
}

export type ScoreAttestationItem = keyof ScoreAttestationItems;

export interface ScoreAttestationInput extends ScoreAttestationItems {
  signatoryName: string;
  signatoryRole: string;
}

export interface ScoreAttestation extends ScoreAttestationInput {
  attestedAt: string | null;
  attestedByUserId: number | null;
}

export interface GradingModeSettings {
  universityId: number;
  institutionType: InstitutionType;
  gradingMode: GradingMode;
  changedAt?: string | null;
  changedByUserId?: number | null;
  contractRef?: string | null;
  /** institutionType === "university" (under MEC). */
  educationInstitution?: boolean;
  /** Effective score mode at an education institution: the professor reads, the assistant only suggests. */
  guardedScore?: boolean;
  attestation?: ScoreAttestation | null;
}

export interface GradingModeUpdateRequest {
  institutionType: InstitutionType;
  gradingMode: GradingMode;
  contractRef?: string | null;
  /** Required for university + score. */
  attestation?: ScoreAttestationInput | null;
}

export interface University {
  id: number;
  name: string;
  code: string; // Fantasy Name (Nome Fantasia) - e.g., USP, BYU
  description?: string;
  // Address fields
  address?: string; // Deprecated - Use individual address fields below
  postalCode?: string; // Postal code (ZIP in US, CEP in Brazil, etc.)
  street?: string;
  streetNumber?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  country?: string;
  taxId?: string; // CNPJ in Brazil, Tax ID in other countries
  contactEmail?: string;
  contactPhone?: string;
  contactPerson?: string;
  website?: string;
  subscriptionTier: number; // 1 = Basic, 2 = Standard, 3 = Premium
  // Plan limits & enterprise config
  isEnterprise?: boolean;
  hasAssignments?: boolean;
  hasAIQuizzes?: boolean;
  hasTutorChat?: boolean;
  /** Provas (graded exams) module switch — super_admin only. */
  hasExams?: boolean;
  /** Professors may create their own disciplines (institution setting). */
  allowProfessorCourseCreation?: boolean;
  dailyChatMessageLimit?: number;
  /** Pricing mode of the active contract ("PerStudentUnlimited" also when there is none). */
  pricingMode?: PricingMode;
  hasContract?: boolean;
  // Grading assistant mode (read-only here; changed via the grading-mode endpoint, super_admin).
  institutionType?: InstitutionType;
  gradingMode?: GradingMode;
  maxCourses?: number | null;
  maxModules?: number | null;
  maxStudents?: number | null;
  stripeCustomerId?: string | null;
  createdByUserId?: number | null;
  createdAt: string;
  updatedAt: string;
  coursesCount?: number;
  professorsCount?: number;
  studentsCount?: number;
  widgetPrimaryColor?: string;
  widgetSecondaryColor?: string;
  widgetDefaultTheme?: string;
  widgetBubbleOpacity?: number;
}

export interface UniversityCreate {
  name: string;
  code: string; // Fantasy Name (Nome Fantasia) - e.g., USP, BYU
  description?: string;
  // Address fields
  address?: string; // Deprecated - Use individual address fields below
  postalCode?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  taxId?: string;
  contactEmail?: string;
  contactPhone?: string;
  contactPerson?: string;
  website?: string;
  subscriptionTier?: number; // 1 = Basic, 2 = Standard, 3 = Premium
  // Plan limits & enterprise config
  isEnterprise?: boolean;
  hasAssignments?: boolean;
  hasAIQuizzes?: boolean;
  hasExams?: boolean;
  hasTutorChat?: boolean;
  dailyChatMessageLimit?: number;
  maxCourses?: number | null;
  maxModules?: number | null;
  maxStudents?: number | null;
}

export interface UniversityUpdate {
  name: string;
  code: string;
  description?: string;
  // Address fields
  address?: string; // Deprecated - Use individual address fields below
  postalCode?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  taxId?: string;
  contactEmail?: string;
  contactPhone?: string;
  contactPerson?: string;
  website?: string;
  subscriptionTier?: number; // 1 = Basic, 2 = Standard, 3 = Premium
  // Plan limits & enterprise config
  isEnterprise?: boolean;
  hasAssignments?: boolean;
  hasAIQuizzes?: boolean;
  hasTutorChat?: boolean;
  hasExams?: boolean;
  dailyChatMessageLimit?: number;
  maxCourses?: number | null;
  maxModules?: number | null;
  maxStudents?: number | null;
}

export interface UniversityWithCourses extends University {
  courses: Course[];
  majors?: Major[];
}

// Major (degree program / graduação) Types
export interface Major {
  id: number;
  universityId: number;
  name: string;
  createdAt?: string;
}

// Course Types
export interface Course {
  id: number;
  name: string;
  code: string;
  description?: string;
  universityId: number;
  universityName?: string;
  externalCourseId?: number | null;
  titleTracks?: string | null;
  enableEnem?: boolean;
  enemArea?: string | null;
  majors?: Major[];
  /** Months each class keeps the course (null = no auto-removal). */
  durationMonths?: number | null;
  /** Set when the course was marked "not in use" (greyed out, closed to students). */
  deactivatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  modulesCount?: number;
  professorsCount?: number;
  studentsCount?: number;
}

export interface CourseCreate {
  name: string;
  code: string;
  description?: string;
  universityId: number;
  externalCourseId?: number | null;
  titleTracks?: string | null;
  enableEnem?: boolean;
  enemArea?: string | null;
  majorIds?: number[];
  durationMonths?: number | null;
}

export interface CourseUpdate {
  name?: string;
  code?: string;
  description?: string;
  externalCourseId?: number | null;
  titleTracks?: string | null;
  enableEnem?: boolean;
  enemArea?: string | null;
  majorIds?: number[];
  durationMonths?: number | null;
}

/** Course lifecycle: duration timer, auto-removal of students, "not in use". */
export type CourseLifecycleStatus =
  | 'no_duration'
  | 'waiting_students'
  | 'running'
  | 'removal_scheduled'
  | 'paused'
  | 'inactive';

export interface CourseLifecycle {
  courseId: number;
  status: CourseLifecycleStatus;
  durationMonths: number | null;
  startedAt: string | null;
  expiresAt: string | null;
  /** When the students will actually be removed (leeway, holds and notice included). */
  removalAt: string | null;
  warningSentAt: string | null;
  extensionDays: number;
  paused: boolean;
  deactivatedAt: string | null;
  /** When the last class was removed because its time ended. */
  studentsRemovedAt: string | null;
  studentsCount: number;
  hasActiveKey: boolean;
  unusedAlertActive: boolean;
  /** Assigned professor or a higher role. */
  canManage: boolean;
}

export type CourseLifecycleAction = 'pause' | 'resume' | 'extend' | 'deactivate' | 'reactivate';

// Semesters (term ranges; drive the "The One" champion title)
export interface Semester {
  id: number;
  universityId: number;
  universityName?: string;
  label: string;
  startsAtUtc: string;
  endsAtUtc: string;
  championsAwarded: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SemesterCreate {
  universityId: number;
  label: string;
  startsAtUtc: string;
  endsAtUtc: string;
}

export interface SemesterUpdate {
  label?: string;
  startsAtUtc?: string;
  endsAtUtc?: string;
}

// Grading Jobs
export interface GradingJob {
  id: number;
  courseId: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  totalSubmissions: number;
  processedSubmissions: number;
  errorMessage?: string;
  processedAt?: string;
  hasResult: boolean;
  gradingCriteria?: string;
  originalFilename?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
  /** Only on create: what the upload did with the corrections (pricing v3). */
  corrections?: CorrectionRunSummary | null;
}

// Quiz Upload Jobs
export interface QuizUploadJob {
  id: number;
  courseId: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  extractedCount: number;
  errorMessage?: string;
  originalFilename?: string;
  processedAt?: string;
  createdAt?: string;
}

export interface CourseWithDetails extends Course {
  university?: University;
  modules: Module[];
  professors: Professor[];
  students: Student[];
}

// AI Model Types
export type AIProvider = 'openai' | 'anthropic' | 'bedrock' | 'deepseek' | 'gemini' | 'xai';

export interface AIModel {
  id: number;
  modelName: string;
  displayName: string;
  provider: AIProvider;
  maxTokens: number;
  supportsVision: boolean;
  supportsFunctionCalling: boolean;
  useForFileExtraction: boolean;
  useForFormatting: boolean;
  useForTopicClassification: boolean;
  inputCostPer1M?: number; // Capital M to match backend DTO
  outputCostPer1M?: number; // Capital M to match backend DTO
  requiredTier: number; // 1 = Basic/Deprecated, 2 = Standard, 3 = Premium
  isActive: boolean;
  isDeprecated: boolean;
  deprecationDate?: string;
  description?: string;
  recommendedFor?: string;
  modulesCount?: number; // For AIModelListDto
  createdAt?: string;
  updatedAt?: string;
}

export interface AIModelCreate {
  modelName: string;
  displayName: string;
  provider: AIProvider;
  maxTokens: number;
  supportsVision: boolean;
  supportsFunctionCalling: boolean;
  useForFileExtraction: boolean;
  useForFormatting: boolean;
  useForTopicClassification: boolean;
  inputCostPer1M?: number;
  outputCostPer1M?: number;
  requiredTier: number;
  isActive: boolean;
  isDeprecated: boolean;
  deprecationDate?: string;
  description?: string;
  recommendedFor?: string;
}

// Module Types
export interface Module {
  id: number;
  name: string;
  code?: string;
  description?: string;
  systemPrompt?: string;
  semester?: number;
  year?: number;
  courseId: number;
  courseName?: string;
  universityId?: number;
  tutorLanguage?: string; // Language for AI tutor responses (pt-br, en, es)
  aiModelId?: number; // Selected AI model
  aiModel?: AIModel; // Populated AI model details
  courseType?: 'MathLogic' | 'Programming' | 'TheoryText'; // Course type - backend selects AI model based on this
  files?: File[]; // Files included in module response (reduces API calls)
  createdAt: string;
  updatedAt: string;
  filesCount?: number;
  tokensCount?: number;
  /** Order of the module in the course outline (0 first). */
  position?: number;
}

export interface ModuleCreate {
  name: string;
  code?: string;
  description?: string;
  systemPrompt?: string;
  semester?: number;
  year?: number;
  courseId: number;
  tutorLanguage?: string;
  aiModelId?: number;
  courseType?: 'MathLogic' | 'Programming' | 'TheoryText';
}

export interface ModuleUpdate {
  name?: string;
  code?: string;
  description?: string;
  systemPrompt?: string;
  semester?: number;
  year?: number;
  courseId?: number;
  tutorLanguage?: string;
  aiModelId?: number;
  courseType?: 'MathLogic' | 'Programming' | 'TheoryText';
}

export interface ModuleWithDetails extends Module {
  course?: Course;
  files: File[];
  tokens: ModuleToken[];
}

// File Types
export interface File {
  id: number;
  name: string;
  fileName: string;
  fileType: string;
  fileSize?: number;
  contentType?: string;
  moduleId: number;
  moduleName?: string;
  courseName?: string;
  blobUrl: string;
  blobContainer?: string;
  blobPath?: string;
  processingStatus?: 'pending' | 'processing' | 'ready' | 'failed';
  // Video/Transcription fields
  sourceType?: 'upload' | 'youtube' | 'url';
  sourceUrl?: string;
  transcriptionStatus?: 'pending' | 'processing' | 'completed' | 'failed';
  transcriptText?: string;
  transcriptLanguage?: string;
  transcriptJobId?: string;
  videoDurationSeconds?: number;
  transcriptedAt?: string;
  transcriptWordCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface FileUpload {
  file: File;
  moduleId: number;
}

export interface FileResponse extends File {
  downloadUrl?: string;
}

// YouTube Transcription Types
export interface AddYoutubeVideoRequest {
  youtubeUrl: string;
  moduleId: number;
  language: string; // 'pt-br' | 'en' | 'es' - REQUIRED by backend
  name?: string;
}

export interface TranscriptionResultDto {
  fileId: number;
  status: string;
  wordCount?: number;
  durationSeconds?: number;
  source: string;
  costUsd?: number;
  language: string;
  transcriptPreview?: string;
}

export interface TranscriptionStatusDto {
  fileId: number;
  name: string;
  status: string;
  wordCount?: number;
  durationSeconds?: number;
  language?: string;
  sourceUrl?: string;
  sourceType?: string;
  completedAt?: string;
  hasTranscript: boolean;
}

export interface TranscriptTextDto {
  fileId: number;
  transcript: string;
  wordCount: number;
  language: string;
}

// Professor Types
// Note: Professors are now stored in the unified Users table
// This interface maps to UserResponse from backend with userType='professor'
export interface Professor {
  id: number; // Maps to userId from backend UserResponse
  username?: string;
  email: string;
  firstName: string;
  lastName: string;
  universityId: number;
  universityName?: string;
  isAdmin: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | null;
  languagePreference?: string;
  themePreference?: string;
  coursesCount?: number;
  assignedCourseIds?: number[]; // Course IDs assigned to this professor
  assignedCourses?: Course[]; // Full course objects (for compatibility)
}

export interface ProfessorCreate {
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  universityId: number;
  isAdmin: boolean;
  languagePreference?: string; // 'pt-br' | 'en' | 'es'
}

export interface ProfessorUpdate {
  email?: string;
  firstName?: string;
  lastName?: string;
  isAdmin?: boolean;
  // null = leave assignments unchanged, [] = unassign all, [ids] = replace
  courseIds?: number[] | null;
}

// Professor Agent Types
export interface ProfessorAgent {
  id: number;
  professorId: number;
  professorName?: string;
  professorEmail?: string;
  universityId: number;
  universityName?: string;
  name: string;
  description?: string;
  systemPrompt?: string;
  openAIAssistantId?: string;
  openAIVectorStoreId?: string;
  tutorLanguage: string;
  aiModelId?: number;
  aiModelDisplayName?: string;
  isActive: boolean;
  tokensCount?: number;
  tokens?: ProfessorAgentToken[];
  createdAt: string;
  updatedAt?: string;
}

export interface ProfessorAgentCreate {
  professorId: number;
  name: string;
  description?: string;
  systemPrompt?: string;
  tutorLanguage?: string;
  aiModelId?: number;
}

export interface ProfessorAgentUpdate {
  name?: string;
  description?: string;
  systemPrompt?: string;
  tutorLanguage?: string;
  aiModelId?: number;
  isActive?: boolean;
}

export interface ProfessorAgentToken {
  id: number;
  token: string;
  professorAgentId: number;
  professorId: number;
  name: string;
  description?: string;
  allowChat: boolean;
  expiresAt?: string;
  isExpired: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ProfessorAgentTokenCreate {
  professorAgentId: number;
  name: string;
  description?: string;
  allowChat?: boolean;
  expiresAt?: string;
}

export interface ProfessorAgentStatus {
  professorId: number;
  professorName: string;
  professorEmail: string;
  hasAgent: boolean;
  agentId?: number;
  agentName?: string;
  agentIsActive?: boolean;
  agentCreatedAt?: string;
}

export interface ProfessorAgentFile {
  id: number;
  name: string;
  fileType: string;
  fileName?: string;
  contentType?: string;
  fileSize?: number;
  isActive: boolean;
  processingStatus?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Student Types
export interface StudentCourseEnrollment {
  courseId: number;
  courseName: string;
  enrolledAt: string;
}

/** Official ENEM question-bank counts (global, shared across institutions). */
export interface EnemBankStatus {
  total: number;
  byYear: Record<string, number>;
  byArea: Record<string, number>;
  availableYears: string[];
}

/** The academic title a student chose to display (resolved from the gamification rollup). */
export interface EquippedTitle {
  key: string;
  type: 'track' | 'global' | 'hidden';
  track?: string | null;
  tier?: string | null;
}

export interface Student {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  externalId?: string; // Matricula
  isActive: boolean;
  universityId?: number;
  universityName?: string;
  enrolledCourses: StudentCourseEnrollment[];
  equippedTitle?: EquippedTitle | null;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentCreate {
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  universityId?: number;
}

export interface StudentUpdate {
  username?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  isActive?: boolean;
}

export interface StudentPaginatedResponse extends PaginatedResponse<Student> {
  activeCount?: number;
}

// Module Token Types (API Schema)
export interface ModuleAccessToken {
  id: number;
  token: string;
  name: string;
  description?: string;
  moduleId: number;
  moduleName?: string;
  courseName?: string;
  allowChat: boolean;
  allowFileAccess: boolean;
  expiresAt?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastUsedAt?: string;
  usageCount?: number;
}

export interface ModuleAccessTokenCreate {
  name: string;
  description?: string;
  moduleId: number;
  allowChat: boolean;
  allowFileAccess: boolean;
  expiresInDays?: number;
}

export interface ModuleAccessTokenUpdate {
  name?: string;
  description?: string;
  allowChat?: boolean;
  allowFileAccess?: boolean;
  isActive?: boolean;
}

// Legacy Module Token Types (for backwards compatibility)
export interface ModuleToken {
  id: number;
  token: string;
  name: string;
  moduleId: number;
  moduleName?: string;
  courseName?: string;
  permissions: TokenPermissions;
  createdAt: string;
  updatedAt: string;
  lastUsed?: string;
  usageCount?: number;
}

export interface TokenPermissions {
  canAskQuestions: boolean;
  canUploadFiles: boolean;
  maxQuestionsPerDay?: number;
  maxFileSizeMb?: number;
}

export interface ModuleTokenCreate {
  name: string;
  moduleId: number;
  permissions: TokenPermissions;
}

export interface ModuleTokenUpdate {
  name?: string;
  permissions?: TokenPermissions;
}

// Super Admin Types
// Note: SuperAdmins are now stored in the unified Users table
// This interface maps to UserResponse from backend with userType='super_admin'
export interface SuperAdmin {
  id: number; // Maps to userId from backend UserResponse
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string | null;
  languagePreference?: string;
  themePreference?: string;
}

export interface SuperAdminCreate {
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  languagePreference?: string; // 'pt-br' | 'en' | 'es'
}

export interface SystemStats {
  totalUniversities: number;
  totalCourses: number;
  totalModules: number;
  totalProfessors: number;
  totalStudents: number;
  totalFiles: number;
  totalTokens: number;
  storageUsedMb: number;
  apiCallsToday: number;
}

// Pagination and Filtering Types
export interface PaginationParams {
  page?: number;
  size?: number; // Backend uses 'size' not 'limit'
  sort?: string;
  order?: 'asc' | 'desc';
  search?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  size: number; // Backend returns 'size' not 'limit'
  totalPages: number;
}

export interface CourseFilters extends PaginationParams {
  universityId?: number;
  professorId?: number;
  search?: string;
}

export interface ModuleFilters extends PaginationParams {
  courseId?: number;
  universityId?: number;
  search?: string;
}

export interface ProfessorFilters extends PaginationParams {
  universityId?: number;
  isAdmin?: boolean;
  search?: string;
}

export interface StudentFilters extends PaginationParams {
  universityId?: number;
  courseId?: number;
  search?: string;
}

export interface FileFilters extends PaginationParams {
  moduleId?: number;
  courseId?: number;
  contentType?: string;
  search?: string;
}

export interface TokenFilters extends PaginationParams {
  moduleId?: number;
  courseId?: number;
  search?: string;
}

// Permission Types
export interface Permission {
  action: 'create' | 'read' | 'update' | 'delete';
  resource: 'university' | 'course' | 'module' | 'professor' | 'student' | 'file' | 'token';
  scope?: 'global' | 'university' | 'course';
}

export interface PermissionContext {
  universityId?: number;
  courseId?: number;
  moduleId?: number;
}

// Permission definition from the backend /api/permissions endpoint
export interface PermissionDefinition {
  id: number;
  code: string;
  resource: string;
  action: string;
  scope: string;
  category: string;
  description?: string;
  displayOrder: number;
}

// Quiz question from the database (Python backend response format via to_dict())
export interface QuizQuestion {
  id: number;
  course_id: number;
  /** Provenance: which module's material this question was generated from (null for uploads). */
  module_id: number | null;
  question_number: number;
  question_text: string;
  difficulty: 'easy' | 'medium' | 'hard';
  options: {
    A: string;
    B: string;
    C: string;
    D: string;
    E?: string | null;
  };
  correct_answer: string;
  explanations: {
    A: string;
    B: string;
    C: string;
    D: string;
    E?: string | null;
  };
  concepts_covered: string[];
  source?: string;
  /** false = switched off by a professor: stays in the bank, students never get it. */
  is_active?: boolean;
}

// Extracted question from AI (before professor review)
export interface ExtractedQuestion {
  question: string;
  options: Record<string, { text: string; explanation: string }>;
  correct_answer: string;
  difficulty: string;
  concepts: string[];
  selected?: boolean; // UI state: whether professor wants to keep this question
}

// AI Tutor Types
export interface TutorQuestion {
  question: string;
  files?: File[];
  moduleToken: string;
}

export interface TutorResponse {
  answer: string;
  sources?: string[];
  confidence?: number;
}

// Form Types
export interface FormError {
  field: string;
  message: string;
}

export interface FormState<T> {
  data: T;
  errors: FormError[];
  isSubmitting: boolean;
  isDirty: boolean;
}

// UI Types
export interface TableColumn<T> {
  key: keyof T | string;
  /** Header content. Usually a string, but accepts a node (e.g. a select-all checkbox). */
  label: string | React.ReactNode;
  sortable?: boolean;
  width?: string;
  render?: (value: any, item: T) => React.ReactNode;
}

export interface FilterOption {
  label: string;
  value: string | number;
}

export interface BreadcrumbItem {
  label: string;
  href?: string;
  isCurrentPage?: boolean;
}

export interface NavigationItem {
  label: string;
  href: string;
  icon?: React.ComponentType<any>;
  roles?: UserRole[]; // 'super_admin', 'manager', 'tutor', 'platform_coordinator', 'professor', or 'student'
  requiresAdmin?: boolean; // @deprecated Legacy field for backward compatibility with professor isAdmin flag
  requiredPermission?: string; // Permission code required to see this item (e.g. 'courses:read')
  children?: NavigationItem[];
}

// API Response Types
export interface APIError {
  message: string;
  code?: string;
  details?: any;
}

export interface APIResponse<T> {
  success: boolean;
  data?: T;
  error?: APIError;
}

// Analytics Types
export interface AnalyticsFilterDto {
  startDate?: string;
  endDate?: string;
  universityId?: number;
  courseId?: number;
  moduleId?: number;
  period?: 'day' | 'week' | 'month' | 'year' | 'all';
  limit?: number;
}

export interface ProviderCostDto {
  provider: string;
  totalMessages: number;
  totalTokens: number;
  estimatedCostUSD: number;
}

export interface ModelCostDto {
  modelName: string;
  totalMessages: number;
  totalTokens: number;
  estimatedCostUSD: number;
}

export interface CostAnalysisDto {
  totalMessages: number;
  totalTokens: number;
  estimatedCostUSD: number;
  startDate?: string;
  endDate?: string;
  costByProvider: { [key: string]: ProviderCostDto };
  costByModel: { [key: string]: ModelCostDto };
  costByModule: { [key: number]: number }; // moduleId -> cost
  costByCourse: { [key: number]: number }; // courseId -> cost
  costByUniversity: { [key: number]: number }; // universityId -> cost
}

export interface TodayCostDto {
  date: string;
  totalMessages: number;
  totalTokens: number;
  estimatedCostUSD: number;
  comparedToYesterday: {
    messagesDiff: number;
    tokensDiff: number;
    costDiff: number;
    messagesPercentChange: number;
    tokensPercentChange: number;
    costPercentChange: number;
  };
  // Video Transcription Costs
  transcriptionCostUSD: number;
  transcriptionVideoCount: number;
  projectedDailyTranscriptionCost: number;
}

export interface PeakHourDto {
  hour: number; // 0-23
  messageCount: number;
  percentage: number;
}

export interface UsageStatsDto {
  date: string;
  totalMessages: number;
  uniqueStudents: number;
  uniqueConversations: number;
  activeModules: number;
  totalTokens: number;
  averageResponseTime: number; // milliseconds
  estimatedCostUSD: number;
  messagesByProvider: { [key: string]: number };
  messagesByModel: { [key: string]: number };
  peakHour?: PeakHourDto;
}

export interface HourlyUsageDto {
  hour: number; // 0-23
  messageCount: number;
  uniqueStudents: number;
  totalTokens: number;
  estimatedCostUSD: number;
}

export interface HourlyUsageResponseDto {
  date: string;
  totalMessages: number;
  hourlyBreakdown: HourlyUsageDto[];
}

export interface DailyTrendDto {
  date: string;
  messageCount: number;
  uniqueStudents: number;
  totalTokens: number;
  estimatedCostUSD: number;
}

export interface UsageTrendsResponseDto {
  startDate: string;
  endDate: string;
  totalMessages: number;
  trends: DailyTrendDto[];
}

export interface StudentActivitySummaryDto {
  studentId: number;
  studentName?: string;
  studentEmail?: string;
  messageCount: number;
  conversationCount: number;
  totalTokens: number;
  estimatedCostUSD: number;
  lastActivityAt: string;
}

export interface TopActiveStudentsResponseDto {
  startDate?: string;
  endDate?: string;
  totalStudents: number;
  topStudents: StudentActivitySummaryDto[];
}

export interface ResponseQualityDto {
  averageResponseTimeMs: number;
  medianResponseTimeMs: number;
  averageTokensPerMessage: number;
  totalMessages: number;
}

export interface ConversationMetricsDto {
  totalConversations: number;
  averageMessagesPerConversation: number;
  medianMessagesPerConversation: number;
  completionRate: number; // percentage of conversations with > 1 message
}

export interface ModuleComparisonItemDto {
  moduleId: number;
  moduleName: string;
  totalMessages: number;
  uniqueStudents: number;
  totalTokens: number;
  estimatedCostUSD: number;
  averageResponseTimeMs: number;
}

export interface ModuleComparisonResponseDto {
  startDate?: string;
  endDate?: string;
  modules: ModuleComparisonItemDto[];
}

export interface FrequentQuestionDto {
  question: string;
  count: number;
  percentage: number;
  similarQuestions: string[];
  category?: string;
  firstAskedAt: string;
  lastAskedAt: string;
}

export interface FrequentlyAskedQuestionsResponseDto {
  totalUniqueQuestions: number;
  startDate?: string;
  endDate?: string;
  questions: FrequentQuestionDto[];
}

export interface DashboardSummaryDto {
  period: string;
  dateRange: {
    start: string;
    end: string;
  };
  overview: {
    totalMessages: number;
    totalCostUSD: number;
    uniqueStudents: number;
    activeModules: number;
    activeCourses: number;
    activeUniversities: number;
  };
  growth: {
    messagesGrowth: number;
    studentGrowth: number;
    costGrowth: number;
  };
  topPerformers: {
    topModule?: {
      moduleId: number;
      moduleName: string;
      messages: number;
    };
    topStudent?: {
      studentId: number;
      studentName: string;
      messages: number;
    };
    topCourse?: {
      courseId: number;
      courseName: string;
      messages: number;
    };
  };
  costBreakdown: {
    byProvider: Record<string, number>;
  };
  healthIndicators: {
    systemHealth: string;
    averageResponseTime: number;
    errorRate: number;
    uptime: number;
  };
}

export interface UsageAnalyticsSummaryResponseDto {
  totalMessages: number;
  totalCostUSD: number;
  uniqueStudents: number;
  averageResponseTime: number; // milliseconds
  comparedToPrevious?: {
    messagesPercentChange: number;
    costPercentChange: number;
    studentsPercentChange: number;
  };
  dailyStats?: Array<{
    date: string;
    totalMessages: number;
    uniqueStudents: number;
  }>;
}

// Pre-computed Analytics Types (from nightly worker aggregation)
export interface QuestionsPerModuleDto {
  modules: ModuleQuestionCountDto[];
  startDate: string;
  endDate: string;
}

export interface ModuleQuestionCountDto {
  moduleId: number;
  moduleName: string;
  courseName: string;
  totalQuestions: number;
  uniqueStudents: number;
  dailyBreakdown: DailyCountDto[];
}

export interface DailyCountDto {
  date: string;
  count: number;
}

export interface TopTopicsResponseDto {
  topics: TopicDto[];
  startDate: string;
  endDate: string;
}

export interface TopicDto {
  topicName: string;
  totalQuestions: number;
  sampleQuestions: string[];
  moduleId: number;
  moduleName: string;
}

export interface QuizPerformanceResponseDto {
  concepts: ConceptPerformanceDto[];
  totalAttempts: number;
  overallSuccessRate: number;
}

export interface ConceptPerformanceDto {
  conceptName: string;
  totalAttempts: number;
  correctCount: number;
  incorrectCount: number;
  successRate: number;
  difficulty?: string;
}

// Rankings / positive highlights (staff-facing gamification leaderboards)
export interface RankingPerformerDto {
  rank: number;
  studentId: number;
  name: string;
  totalXp: number;
  level: number;
  tier: string;
  currentStreakDays: number;
  longestStreakDays: number;
  displayedTitleKey?: string | null;
}

export interface RankingValueDto {
  rank: number;
  studentId: number;
  name: string;
  value: number;
  displayedTitleKey?: string | null;
}

export interface EngagementTotalsDto {
  questions: number;
  quizzes: number;
  flashcards: number;
  studyPlans: number;
  activeStudents: number;
}

export interface RankingsResponseDto {
  topPerformers: RankingPerformerDto[];
  mostImproved: RankingValueDto[];
  longestStreaks: RankingValueDto[];
  mostActive: RankingValueDto[];
  mostBadges: RankingValueDto[];
  engagement: EngagementTotalsDto;
  totalStudents: number;
}

// Unified dashboard response combining all dashboard data
export interface UnifiedDashboardResponseDto {
  summary: DashboardSummaryDto;
  trends: UsageTrendsResponseDto;
  todayUsage: UsageStatsDto;
  todayCost: TodayCostDto;
}

// Audit Log Types
export interface AuditLog {
  id: number;
  userId: number;
  username: string;
  universityId?: number;
  action: 'Create' | 'Update' | 'Delete';
  entityType: string;
  entityId: number;
  entityName?: string;
  changes?: string; // JSON string
  createdAt: string;
}

export interface AuditLogFilters extends PaginationParams {
  universityId?: number;
  userId?: number;
  action?: string;
  entityType?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
}

// Provider Keys - API key management for AI providers
export interface ProviderKey {
  id: number;
  provider: string;
  keyName: string;
  maskedKey?: string;
  region?: string;
  priority: number;
  isActive: boolean;
  lastUsedAt?: string;
  failureCount: number;
  lastFailureAt?: string;
  cooldownUntil?: string;
  createdAt: string;
}

export interface ProviderKeyCreate {
  provider: string;
  keyName: string;
  apiKey: string;
  region?: string;
  priority?: number;
  isActive?: boolean;
}

export interface ProviderKeyUpdate {
  keyName?: string;
  apiKey?: string;
  region?: string;
  priority?: number;
  isActive?: boolean;
}

// Course Type Models - AI model assignment per course type
export interface CourseTypeModel {
  id: number;
  courseType: string;
  aiModelId: number;
  aiModelName?: string;
  aiModelDisplayName?: string;
  aiModel?: AIModel;
  priority: number;
  isActive: boolean;
}

export interface CourseTypeModelCreate {
  courseType: string;
  aiModelId: number;
  priority?: number;
  isActive?: boolean;
}

export interface CourseTypeModelUpdate {
  aiModelId?: number;
  priority?: number;
  isActive?: boolean;
}

// Engagement / evasion analytics
export interface AtRiskStudentsDto {
  totalEnrolled: number;
  activeStudents: number;
  atRiskCount: number;
  windowDays: number;
  students: AtRiskStudentDto[];
}

export interface RiskPredictionsDto {
  windowDays: number;
  totalEnrolled: number;
  highRiskCount: number;
  mediumRiskCount: number;
  students: RiskStudentDto[];
}

export interface CourseStatsDto {
  courseId: number;
  courseName: string;
  enrolled: number;
  active: number;
  atRisk: number;
  totalXp: number;
  avgLevel: number;
  questions: number;
  quizzes: number;
}

export interface CourseStatsResponseDto {
  windowDays: number;
  courses: CourseStatsDto[];
}

export interface ModuleStatsDto {
  moduleId: number;
  moduleName: string;
  active: number;
  totalXp: number;
  questions: number;
  quizzes: number;
}

export interface ModuleStatsResponseDto {
  courseId: number;
  courseName: string;
  windowDays: number;
  modules: ModuleStatsDto[];
}

export interface PedagogicalAlertDto {
  type: 'evasion' | 'concept';
  severity: 'high' | 'medium';
  courseId: number;
  courseName: string;
  moduleId?: number | null;
  moduleName?: string | null;
  concept?: string | null;
  metric: number;
  count: number;
}

export interface PedagogicalAlertsResponseDto {
  alerts: PedagogicalAlertDto[];
}

export interface ExecutiveSummaryDto {
  windowDays: number;
  universityName?: string | null;
  generatedAt: string;
  totalCourses: number;
  totalEnrolled: number;
  totalActive: number;
  activeRate: number;
  atRisk: number;
  atRiskRate: number;
  totalXp: number;
  avgLevel: number;
  totalQuestions: number;
  totalQuizzes: number;
  topCourses: Array<{ courseName: string; enrolled: number; active: number }>;
  worstConcepts: Array<{ concept: string; moduleName: string; successRate: number }>;
}

export interface RiskStudentDto {
  studentId: number;
  name: string;
  email: string;
  riskLevel: 'high' | 'medium';
  signal: 'inactive' | 'went_quiet' | 'declining';
  messagesCurrentWindow: number;
  messagesPreviousWindow: number;
  lastActivityAt?: string | null;
  courseNames: string[];
}

export interface AtRiskStudentDto {
  studentId: number;
  name: string;
  email: string;
  lastActivityAt?: string | null;
  courseNames: string[];
}

export interface DailyAISummaryDto {
  date: string;
  summaryText: string;
  highlights: string[];
  generatedAt?: string | null;
}

// Course calendar events
export type CourseEventType = 'test' | 'assignment' | 'holiday' | 'field_event' | 'other';

export interface CourseEvent {
  /** Null for synthesized assignment entries (assignment without a linked event). */
  id: number | null;
  courseId: number;
  moduleId?: number | null;
  moduleName?: string | null;
  assignmentId?: number | null;
  title: string;
  description?: string | null;
  eventType: CourseEventType;
  startsAtUtc: string;
  endsAtUtc?: string | null;
  remind7Days: boolean;
  remind3Days: boolean;
  remind2Days: boolean;
  remind24Hours: boolean;
  isSynthesized: boolean;
}

export interface ExtractedCalendarEvent {
  title: string;
  eventType: CourseEventType;
  date?: string | null;   // YYYY-MM-DD (São Paulo)
  time?: string | null;   // HH:MM (São Paulo) or empty
  description?: string | null;
}

export interface CalendarImportJob {
  id: number;
  courseId: number;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'confirmed';
  extractedCount: number;
  confirmedCount: number;
  errorMessage?: string | null;
  originalFilename?: string | null;
  processedAt?: string | null;
  confirmedAt?: string | null;
  createdAt: string;
  events: ExtractedCalendarEvent[];
}

export interface CourseEventCreate {
  courseId: number;
  moduleId?: number | null;
  assignmentId?: number | null;
  title: string;
  description?: string;
  eventType: CourseEventType;
  startsAtUtc: string;
  endsAtUtc?: string | null;
  remind7Days: boolean;
  remind3Days: boolean;
  remind2Days: boolean;
  remind24Hours: boolean;
}

export interface CourseEventUpdate {
  title: string;
  description?: string;
  eventType: CourseEventType;
  startsAtUtc: string;
  endsAtUtc?: string | null;
  moduleId?: number | null;
  remind7Days: boolean;
  remind3Days: boolean;
  remind2Days: boolean;
  remind24Hours: boolean;
}

// Plans & Subscriptions
export interface Plan {
  id: number;
  name: string;
  slug: string;
  description?: string;
  monthlyPriceBRL: number;
  stripePriceId?: string | null;
  maxCourses: number;
  maxModules: number;
  maxStudents?: number | null;
  hasAIQuizzes: boolean;
  hasWhatsApp: boolean;
  hasPrioritySupport: boolean;
  hasCustomModelConfig: boolean;
  hasAssignments: boolean;
  trialDays: number;
  displayOrder: number;
  isActive: boolean;
  isCustom: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PlanCreate {
  name: string;
  slug: string;
  description?: string;
  monthlyPriceBRL: number;
  stripePriceId?: string;
  maxCourses: number;
  maxModules: number;
  maxStudents?: number | null;
  hasAIQuizzes: boolean;
  hasWhatsApp: boolean;
  hasPrioritySupport: boolean;
  hasCustomModelConfig: boolean;
  hasAssignments: boolean;
  trialDays: number;
  displayOrder: number;
  isActive: boolean;
  isCustom: boolean;
}

export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete' | 'expired';

export interface Subscription {
  id: number;
  universityId: number;
  universityName?: string;
  planId: number;
  plan?: Plan;
  planName?: string;
  planSlug?: string;
  status: SubscriptionStatus;
  stripeSubscriptionId?: string;
  stripeCustomerId?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  trialEndsAt?: string;
  canceledAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface UniversityLimits {
  maxCourses: number;
  maxModules: number;
  maxStudents?: number | null;
  currentCourses: number;
  currentModules: number;
  currentStudents?: number;
  hasAIQuizzes: boolean;
  hasWhatsApp: boolean;
  hasAssignments?: boolean;
  planName: string;
  planSlug: string;
  overLimitCourseIds?: number[];
  overLimitModuleIds?: number[];
  overLimitStudentIds?: number[];
}

export interface UniversityRegistration {
  universityName: string;
  universityCode: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  planSlug: string;
}

// Student Import Types
export interface StudentImportResult {
  jobId: number;
  totalRows: number;
  createdCount: number;
  enrolledCount: number;
  skippedCount: number;
  errorCount: number;
  errors: StudentImportError[];
}

export interface StudentImportError {
  row: number;
  matricula: string;
  email: string;
  /** Human-readable fallback message (English, from the backend). */
  reason: string;
  /** Stable code the frontend localizes (see students.import.errors.*). Optional. */
  reasonCode?: string;
}

export interface StudentMassUnenrollResult {
  totalRows: number;
  unenrolledStudents: number;
  removedEnrollments: number;
  notFoundCount: number;
  skippedCount: number;
  errors: StudentImportError[];
}

export interface StudentImportJob {
  id: number;
  universityId: number;
  courseId: number;
  courseName?: string;
  uploadedByName?: string;
  fileName: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  totalRows: number;
  createdCount: number;
  enrolledCount: number;
  skippedCount: number;
  errorCount: number;
  errorDetails?: string;
  processedAt?: string;
  createdAt: string;
}

// Assignments
export interface AssignmentContextFile {
  id: number;
  originalFileName: string;
  fileSizeBytes: number;
  contentType: string;
  downloadUrl?: string;
}

export interface Assignment {
  id: number;
  courseId: number;
  courseName?: string;
  moduleId?: number | null;
  moduleName?: string | null;
  title: string;
  description?: string;
  dueDate: string;
  isPublished: boolean;
  isActive: boolean;
  originalFileName: string;
  fileSizeBytes: number;
  contentType: string;
  keywords: string[];
  gradingCriteria?: string;
  rubricOriginalFileName?: string;
  createdByUserId: number;
  downloadUrl?: string;
  rubricDownloadUrl?: string;
  contextFiles: AssignmentContextFile[];
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentCreate {
  courseId: number;
  /** Module the task is placed in (placement only; the course owns the task). */
  moduleId?: number | null;
  title: string;
  description?: string;
  dueDate: string;
  keywords?: string[];
  gradingCriteria?: string;
  file: globalThis.File;
  rubricFile?: globalThis.File;
  contextFiles?: globalThis.File[];
}

export interface AssignmentUpdate {
  /** null clears the placement. */
  moduleId?: number | null;
  title: string;
  description?: string;
  dueDate: string;
  keywords?: string[];
  gradingCriteria?: string;
}

// ============================================================================
// LTI 1.3 — connecting an LMS (Moodle, Canvas, ...) to Tutoria
// ============================================================================

/** The URLs an LMS administrator pastes into their platform. */
export interface LtiSetupInfo {
  loginUrl: string;
  launchUrl: string;
  jwksUrl: string;
  enabled: boolean;
}

// Per-institution keys for the Moodle grading assistant plugin (quiz_tutoria).
// Mirrors TutoriaApi DTOs/UniversityApiKeyDtos.cs.
export interface UniversityApiKeySetupInfo {
  universityId: number;
  universityName: string;
  /** Whether the grading feature is enabled for the institution. */
  enabled: boolean;
}

export interface UniversityApiKey {
  id: number;
  name: string;
  /** First characters of the key, e.g. "tgk_3f9a1c" — the full key is never returned again. */
  keyPrefix: string;
  createdAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  isActive: boolean;
}

/** Returned once, on creation — the only time the full key is visible. */
export interface CreatedUniversityApiKey extends UniversityApiKey {
  key: string;
}

export interface LtiDeployment {
  id: number;
  deploymentId: string;
  isActive: boolean;
}

export interface LtiRegistration {
  id: number;
  issuer: string;
  clientId: string;
  authLoginUrl: string;
  authTokenUrl: string;
  keySetUrl: string;
  name?: string | null;
  universityId: number;
  universityName?: string | null;
  isActive: boolean;
  deployments: LtiDeployment[];
  createdAt?: string | null;
}

export interface LtiRegistrationCreate {
  issuer: string;
  clientId: string;
  deploymentId: string;
  authLoginUrl: string;
  authTokenUrl: string;
  keySetUrl: string;
  name?: string;
  universityId: number;
}

/**
 * An LMS course seen on a launch. `courseId` is null until an admin links it —
 * Tutoria never guesses, so unmapped courses surface in the UI instead.
 */
export interface LtiContextMapping {
  id: number;
  contextId: string;
  contextTitle?: string | null;
  contextLabel?: string | null;
  courseId?: number | null;
  courseName?: string | null;
  lastSeenAt?: string | null;
  isMapped: boolean;
}

// ---------------------------------------------------------------------------
// Provas (graded exams) — .NET professor API `api/exams`. All dates are UTC ISO.
// ---------------------------------------------------------------------------

export type ExamStatus = 'hidden' | 'upcoming' | 'open' | 'closed';
export type ExamAvailabilityMode = 'schedule' | 'manual';
export type ExamQuestionType = 'multiple_choice' | 'open';
export type ExamAttemptStatus = 'in_progress' | 'submitted' | 'expired';

export interface ExamBankMatch {
  quizId: number;
  questionText: string;
}

export interface ExamListItem {
  id: number;
  courseId: number;
  moduleId: number | null;
  moduleName: string | null;
  title: string;
  isVisible: boolean;
  availabilityMode: ExamAvailabilityMode;
  isOpen: boolean;
  opensAt: string | null;
  closesAt: string | null;
  timeLimitMinutes: number | null;
  maxAttempts: number;
  questionCount: number;
  totalPoints: number;
  hasOpenQuestions: boolean;
  attemptCount: number;
  submittedCount: number;
  status: ExamStatus;
  /** true once the exam has ≥ 1 attempt: questions and attempt rules are frozen. */
  locked: boolean;
  /** Attempts whose correction was confirmed (includes released ones). */
  approvedCount: number;
  /** Attempts whose grade the student can see. */
  releasedCount: number;
  /** Exam not open and ≥ 1 confirmed correction: MC questions may go to the practice bank. */
  canSendToBank: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExamQuestion {
  id: number;
  position: number;
  type: ExamQuestionType;
  text: string;
  points: number;
  options: string[] | null;
  correctOptionIndex: number | null;
  expectedAnswer: string | null;
  sourceQuizId: number | null;
  bankMatch: ExamBankMatch | null;
  /** Practice-bank quiz created from this question (phase 2 "Enviar ao banco"). */
  sentToBankQuizId: number | null;
  sentToBankAt: string | null;
}

/**
 * How the assistant helps on open answers. "guarded_score" = score mode at an
 * education institution (CNE/CP 1/2026): read the whole answer first, the
 * suggestion is shown only after, nothing is pre-filled.
 */
export type ExamAssistantMode = 'feedback' | 'score' | 'guarded_score';

export interface ExamDetail extends ExamListItem {
  assistantMode?: ExamAssistantMode;
  instructions: string | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  questions: ExamQuestion[];
}

export interface ExamUpsertRequest {
  courseId: number;
  moduleId?: number | null;
  title: string;
  instructions?: string | null;
  availabilityMode: ExamAvailabilityMode;
  opensAt?: string | null;
  closesAt?: string | null;
  timeLimitMinutes?: number | null;
  maxAttempts: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

export interface ExamQuestionUpsertRequest {
  type: ExamQuestionType;
  text: string;
  points: number;
  options?: string[] | null;
  correctOptionIndex?: number | null;
  expectedAnswer?: string | null;
  acknowledgeBankMatch: boolean;
}

export interface ExamImportRequest {
  quizIds: number[];
  points?: number | null;
  acknowledgeBankMatch: boolean;
}

export interface ExamIntegrityCounts {
  leftPage: number;
  leftPageSeconds: number;
  paste: number;
  pastedChars: number;
  copyBlocked: number;
  keylessInput: number;
  fullscreenExit: number;
  aiExtension: number;
  concurrentSession: number;
  resumed: number;
}

export interface ExamAttemptSummary {
  id: number;
  studentId: number;
  studentName: string;
  matricula: string | null;
  attemptNumber: number;
  status: ExamAttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  deadlineAt: string | null;
  autoScore: number | null;
  autoMaxScore: number | null;
  hasOpenQuestions: boolean;
  integrity: ExamIntegrityCounts;
  /** A signal worth a human look — never a verdict. */
  flagged: boolean;
  reviewStatus: ExamReviewStatus;
  /** Questions ticked "Conferida". */
  reviewedCount: number;
  questionCount: number;
  /** Set once the correction is confirmed. */
  finalScore: number | null;
  maxScore: number | null;
  approvedAt: string | null;
  /** null = the student doesn't see the grade. */
  releasedAt: string | null;
  /** Student contestations (contestações) still waiting for an answer. */
  openAppeals?: number;
}

// --- Phase 2: human review (correção), grade release, send to bank ---------

export type ExamReviewStatus = 'pending' | 'approved';

/** One integrity event of the attempt timeline (oldest first). */
export interface ExamIntegrityEvent {
  /** left_page, paste, copy_blocked, context_menu_blocked, keyless_input, fullscreen_exit, ai_extension, … */
  type: string;
  questionId: number | null;
  chars: number | null;
  durationMs: number | null;
  detail: string | null;
  occurredAt: string;
}

/**
 * Assistant help for an open answer. Keys stay snake_case (stored JSON object).
 * A suggestion only: never auto-fills points nor ticks "Conferida".
 */
export interface ExamAiDraft {
  summary: string;
  covered: string[];
  missing: string[];
  feedback: string;
  /** Only for corporate "score" institutions. */
  suggested_verdict: 'correct' | 'partial' | 'incorrect' | null;
  suggested_points: number | null;
  mode: ExamAssistantMode;
}

/** Guarded score: how the professor's grade compares with the assistant's suggestion. */
export type ExamSuggestionDecision = 'accepted' | 'changed';

export interface ExamReviewAnswer {
  answerId: number | null;
  /** Index into the question's options (exam order). */
  selectedOptionIndex: number | null;
  textAnswer: string | null;
  /** null = blank answer. */
  answeredAt: string | null;
  /** MC only, computed from the key. */
  isCorrect: boolean | null;
  /** MC only: the key's suggestion the professor confirms. */
  autoPoints: number | null;
  reviewedPoints: number | null;
  reviewerComment: string | null;
  /** non-null = "Conferida". */
  reviewedAt: string | null;
  aiDraft: ExamAiDraft | null;
  aiDraftAt: string | null;
  aiDraftCount: number;
  aiDraftsLeft: number;
  /** Time of the latest "Li a resposta inteira" tick, by whichever reviewer. */
  answerReadAt?: string | null;
  /**
   * Open answer at an education institution (any grading mode): the read gate
   * applies — the assistant and "Conferida" stay locked until `readByMe`.
   */
  readRequired?: boolean;
  /**
   * The current user ticked "Li a resposta inteira" (the read is per reviewer).
   * While `readRequired && !readByMe` the API sends aiDraft/suggestedPoints null.
   */
  readByMe?: boolean;
  /** Guarded score: the assistant's suggested points (snapshot). */
  suggestedPoints?: number | null;
  /** Guarded score: set when "Conferida" is ticked and a suggestion exists. */
  suggestionDecision?: ExamSuggestionDecision | null;
}

export interface ExamReviewQuestion {
  questionId: number;
  /** 1..n, exam order. */
  position: number;
  type: ExamQuestionType;
  text: string;
  points: number;
  options: string[] | null;
  correctOptionIndex: number | null;
  expectedAnswer: string | null;
  answer: ExamReviewAnswer;
}

export interface ExamAttemptReview {
  id: number;
  examId: number;
  examTitle: string;
  studentId: number;
  studentName: string;
  matricula: string | null;
  attemptNumber: number;
  status: ExamAttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  deadlineAt: string | null;
  autoScore: number | null;
  autoMaxScore: number | null;
  reviewStatus: ExamReviewStatus;
  finalScore: number | null;
  maxScore: number | null;
  /** General comment for the student (sent on approve). */
  reviewerComment: string | null;
  approvedAt: string | null;
  approvedByName: string | null;
  releasedAt: string | null;
  releasedByName: string | null;
  /** "Corrigir prova" requests used since the last super admin reset. */
  assistantRequestsUsed: number;
  reviewedCount: number;
  questionCount: number;
  /** Sum of the points given so far. */
  currentScore: number;
  integrity: ExamIntegrityCounts;
  flagged: boolean;
  events: ExamIntegrityEvent[];
  questions: ExamReviewQuestion[];
}

export interface ExamQuestionReviewRequest {
  points: number | null;
  comment: string | null;
  /** true requires points; false unticks (keeps points/comment). */
  reviewed: boolean;
  /** "Li a resposta inteira" by the current reviewer (each reviewer marks their own read). */
  answerRead?: boolean;
}

/** `GET api/exams/{id}/assistant-report` — agreement/bias monitoring (guarded score). */
export interface ExamAssistantReportQuestion {
  questionId: number;
  position: number;
  suggestions: number;
  accepted: number;
  changed: number;
  avgAbsDifference: number | null;
}

export interface ExamAssistantReport {
  suggestions: number;
  accepted: number;
  changed: number;
  raised: number;
  lowered: number;
  avgAbsDifference: number | null;
  questions: ExamAssistantReportQuestion[];
}

export type ExamAppealStatus = 'open' | 'answered';

/** A student's contestação of a released grade (general when questionId is null). */
export interface ExamAppeal {
  id: number;
  attemptId: number;
  studentName: string;
  matricula: string | null;
  questionId: number | null;
  questionPosition: number | null;
  message: string;
  status: ExamAppealStatus;
  response: string | null;
  createdAt: string;
  respondedAt: string | null;
}

/** Python `POST …/ai-draft` response. */
/** Python "Corrigir prova": the assistant drafted the whole test (1 correction, up to 3 requests). */
export interface ExamAiCorrectionResponse {
  requests_used: number;
  requests_left: number;
  max_open_questions: number;
  over_question_limit: number;
  failed: number;
  answers: Array<{
    question_id: number;
    status: 'drafted' | 'failed' | 'reviewed' | 'blank' | 'over_limit';
    read_required?: boolean;
  }>;
}

export interface ExamAiDraftResponse {
  ai_draft: ExamAiDraft;
  ai_draft_at: string;
  ai_draft_count: number;
  ai_drafts_left: number;
}

/** Python `POST …/send-to-bank` response. */
export interface ExamSendToBankResponse {
  quiz_id: number;
  sent_to_bank_at: string;
}

export interface ExamPinRosterItem {
  studentId: number;
  name: string;
  matricula: string | null;
  email: string | null;
  hasPin: boolean;
  issuedAt: string | null;
  lockedUntil: string | null;
}

export interface ExamPinGenerateRequest {
  courseId: number;
  studentIds?: number[] | null;
  regenerate: boolean;
  sendEmail: boolean;
}

/** Plaintext PINs exist ONLY in this response — never stored or refetchable. */
export interface ExamPinGenerated {
  studentId: number;
  name: string;
  matricula: string | null;
  email: string | null;
  pin: string;
  emailed: boolean;
}

// ---------------- Provas phase 3: grade exports + grade deliveries ----------------

export interface ExamGradebookQuestion {
  id: number;
  position: number;
  type: ExamQuestionType;
  points: number;
}

/** One row per attempt. score/percent are the professor's confirmed grade (null until approved). */
export interface ExamGradebookRow {
  studentId: number;
  name: string;
  matricula: string | null;
  attemptId: number;
  attemptNumber: number;
  status: ExamAttemptStatus;
  reviewStatus: ExamReviewStatus;
  submittedAt: string | null;
  score: number | null;
  maxScore: number;
  percent: number | null;
  releasedAt: string | null;
  flagged: boolean;
  /** Keyed by question id (JSON object keys are strings). */
  questionPoints: Record<string, number | null>;
}

export interface ExamGradebook {
  examId: number;
  title: string;
  courseName: string;
  courseCode: string;
  maxScore: number;
  questions: ExamGradebookQuestion[];
  rows: ExamGradebookRow[];
}

export type ExamExportFormat = 'csv' | 'xlsx';

export type GradeDeliveryChannel = 'rest' | 'lti';
export type GradeDeliveryEvent = 'released' | 'withdrawn';
export type GradeDeliveryStatus = 'pending' | 'sent' | 'failed' | 'skipped';

export interface GradeDelivery {
  id: number;
  channel: GradeDeliveryChannel;
  event: GradeDeliveryEvent;
  studentId: number;
  studentName: string;
  matricula: string | null;
  attemptId: number | null;
  /** LMS course name for lti deliveries. */
  target: string | null;
  status: GradeDeliveryStatus;
  attemptCount: number;
  lastError: string | null;
  responseStatus: number | null;
  deliveredAt: string | null;
  nextAttemptAt: string;
  createdAt: string;
}

export interface GradeDeliveryOverview {
  restEnabled: boolean;
  /** Names of the linked LMS courses that receive grades. */
  ltiTargets: string[];
  deliveries: GradeDelivery[];
  pending: number;
  sent: number;
  failed: number;
  skipped: number;
}

/** The institution's REST endpoint that receives released grades ("Avançado"). */
export interface GradePushSettings {
  universityId: number;
  url: string | null;
  enabled: boolean;
  hasSecret: boolean;
  secretHint: string | null;
}

export interface GradePushTestResult {
  ok: boolean;
  status: number | null;
  error: string | null;
}

// --- Staff home and corrections inbox (Phase 0, api/staff) ------------------

export type StaffDeadlineKind = 'assignment' | 'exam_opens' | 'exam_closes' | 'event';

export interface StaffCourseSetup {
  hasModules: boolean;
  hasMaterial: boolean;
  hasAssistantInstructions: boolean;
  hasStudents: boolean;
  /** An active access key exists, or another LMS is linked to the course by LTI. */
  hasAccess: boolean;
}

export interface StaffHomeCourse {
  id: number;
  name: string;
  code: string | null;
  universityId: number;
  universityName: string | null;
  deactivatedAt: string | null;
  modulesCount: number;
  studentsCount: number;
  filesCount: number;
  activeKeysCount: number;
  hasLtiLink: boolean;
  hasAssistantInstructions: boolean;
  pendingReviews: number;
  nextDeadline: { kind: StaffDeadlineKind; title: string; at: string } | null;
  setup: StaffCourseSetup;
}

export type CorrectionKind = 'exam_attempt' | 'appeal';

export interface CorrectionItem {
  kind: CorrectionKind;
  examId: number;
  examTitle: string;
  courseId: number;
  courseName: string;
  attemptId: number | null;
  appealId: number | null;
  studentName: string;
  matricula: string | null;
  submittedAt: string | null;
  reviewedCount: number | null;
  questionCount: number | null;
}

export interface StaffUpcomingItem {
  kind: StaffDeadlineKind;
  title: string;
  courseId: number;
  courseName: string;
  at: string;
  examId?: number | null;
  assignmentId?: number | null;
}

export interface StaffHome {
  courses: StaffHomeCourse[];
  pendingReviews: CorrectionItem[];
  pendingReviewsTotal: number;
  upcoming: StaffUpcomingItem[];
}

export interface CorrectionsPage {
  items: CorrectionItem[];
  total: number;
  page: number;
  size: number;
  counts: { examAttempts: number; appeals: number };
}

// --- Identity: MFA and "Entrar como" -----------------------------------------

export interface MfaStatus {
  /** false when the server has no MFA encryption key configured yet. */
  available: boolean;
  enabled: boolean;
  enabledAt: string | null;
  backupCodesLeft: number;
}

export interface MfaSetup {
  secret: string;
  otpauthUri: string;
}

export interface ImpersonationStart {
  accessToken: string;
  expiresAt: string;
  user?: unknown;
}

// --- Course assistant (course-wide default + module override) ----------------

export interface CourseAssistantModule {
  id: number;
  name: string;
  position: number;
  instructions: string;
  /** The module has no instructions of its own and uses the course default. */
  usesCourseDefault: boolean;
  tutorLanguage: string;
}

export interface CourseAssistant {
  courseId: number;
  instructions: string | null;
  modules: CourseAssistantModule[];
}

// ---------------------------------------------------------------------------
// Pricing v3 (Calculadora, contracts). Every number comes from TutoriaApi's
// pricing engine; the dashboard never computes a price.
// ---------------------------------------------------------------------------

export type PricingMode = 'PerStudentUnlimited' | 'Licensed';
export type StudentType = 'chatOnly' | 'both' | 'gradingOnly';
export type MessageCapScope = 'student' | 'institution';

export interface StudentCounts {
  chatOnly: number;
  both: number;
  gradingOnly: number;
}

export interface TypePrices {
  chatOnly: number;
  both: number;
  gradingOnly: number;
}

export interface NegotiatedPrices {
  chatOnly?: number | null;
  both?: number | null;
  gradingOnly?: number | null;
}

export interface PricingTypeLine {
  type: StudentType;
  students: number;
  pricePerStudent: number;
  monthlyTotal: number;
  /** Super admin "Visão interna" only (null in the default view). */
  minimum: number | null;
  belowMinimum: boolean;
  negotiated: boolean;
}

export interface PaymentRow {
  month: number;
  setup: number;
  monthly: number;
  total: number;
}

export interface LicensedBlocks {
  platform: number;
  chat: number;
  grading: number;
  platformFloor: number;
}

export interface PricingBreakEven {
  type: StudentType;
  /** null = never cheaper. */
  students: number | null;
}

export interface PricingScenario {
  key: string;
  mode: PricingMode;
  messageLimit: number | null;
  correctionsPerYear: number | null;
  lengthMonths: number;
  students: StudentCounts;
  prices: TypePrices;
  lines: PricingTypeLine[];
  monthlyTotal: number;
  contractTotal: number;
  setupFee: number;
  chargeSetup: boolean;
  totalWithSetup: number;
  averagePerStudent: number;
  correctionsIncluded: number | null;
  schedule: PaymentRow[];
  savingPerMonth: number | null;
  isCheapest: boolean;
  anyBelowMinimum: boolean;
  blocks: LicensedBlocks | null;
  minimums: TypePrices | null;
  breakEvens: PricingBreakEven[];
}

export interface SimulationResult {
  pricingVersion: string;
  perStudent: PricingScenario;
  licensed: PricingScenario[];
  messageAxis: number[];
  correctionAxis: number[];
  cheapestKey: string;
}

export interface SimulateRequest {
  chatOnlyStudents: number;
  bothStudents: number;
  gradingOnlyStudents: number;
  lengthMonths: number;
  setupFee: number;
  chargeSetup: boolean;
  /** Negotiated prices by scenario key. */
  negotiated?: Record<string, NegotiatedPrices>;
}

export interface PricingCatalog {
  version: string;
  platformMonthly: number;
  platformFloorMonthly: number;
  pricePerExpectedMessage: number;
  pricePerCorrection: number;
  setupFee: number;
  messageOptions: { limit: number; expectedMessages: number; block: number }[];
  correctionOptions: { perYear: number; block: number }[];
  lengthOptions: number[];
  perStudentPrices: TypePrices;
  perStudentMinimums: TypePrices;
  licensedCorrectionLimits: CorrectionLimits;
  perStudentCorrectionLimits: CorrectionLimits;
  maxOpenQuestionsPerTest: number;
  sliderSteps: { from: number; to: number; step: number }[];
}

export interface PricingSimulationSummary {
  id: number;
  number: number;
  institutionName: string;
  universityId: number | null;
  pricingVersion: string;
  createdByName: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PricingSimulation extends PricingSimulationSummary {
  input: SimulateRequest;
  results: SimulationResult | null;
  selectedScenarios: string[];
}

export interface SaveSimulationRequest {
  institutionName?: string | null;
  universityId?: number | null;
  input: SimulateRequest;
  selectedScenarios: string[];
}

export type ContractManualField =
  | 'priceChatOnly'
  | 'priceBoth'
  | 'priceGradingOnly'
  | 'monthlyTotal'
  | 'contractTotal'
  | 'correctionsIncluded';

export interface ContractRequest {
  pricingMode: PricingMode;
  chatOnlyStudents: number;
  bothStudents: number;
  gradingOnlyStudents: number;
  messageLimitPerStudent: number | null;
  messageCapScope: MessageCapScope;
  correctionsPerStudentPerYear: number | null;
  lengthMonths: number;
  startsAt?: string | null;
  setupFee: number;
  chargeSetup: boolean;
  priceChatOnly?: number | null;
  priceBoth?: number | null;
  priceGradingOnly?: number | null;
  monthlyTotal?: number | null;
  contractTotal?: number | null;
  correctionsIncluded?: number | null;
  manualFields: ContractManualField[];
  confirmBelowMinimum: boolean;
  confirmSetupOverride: boolean;
  billingNote?: string | null;
}

export interface ContractTopUp {
  id: number;
  kind: string;
  quantity: number;
  priceBRL: number;
  note: string | null;
  grantedByUserId: number;
  createdAt: string | null;
}

export interface UniversityContract {
  id: number;
  universityId: number;
  pricingMode: PricingMode;
  status: 'active' | 'ended';
  chatOnlyStudents: number;
  bothStudents: number;
  gradingOnlyStudents: number;
  messageLimitPerStudent: number | null;
  messageCapScope: MessageCapScope;
  correctionsPerStudentPerYear: number | null;
  lengthMonths: number;
  startsAt: string;
  endsAt: string;
  priceChatOnly: number;
  priceBoth: number;
  priceGradingOnly: number;
  monthlyTotal: number;
  contractTotal: number;
  setupFee: number;
  chargeSetup: boolean;
  correctionsIncluded: number | null;
  correctionsTopUps: number;
  manualFields: ContractManualField[];
  belowMinimumConfirmed: boolean;
  setupOverrideConfirmed: boolean;
  billingNote: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  endedAt: string | null;
  endReason: string | null;
  topUps: ContractTopUp[];
}
