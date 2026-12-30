export type AppRole = 'student' | 'admin' | 'faculty';

export type VerificationStatus =
  | 'VERIFIED_OFFICIAL'
  | 'USER_REPORTED'
  | 'PENDING_VERIFICATION'
  | 'CONFLICTING'
  | 'OUTDATED'
  | 'ARCHIVED';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: AppRole;
  usn: string | null;
  course_id: string | null;
  semester_number: number | null;
  division: 'A' | 'B' | 'C' | null;
  phone: string | null;
  preferred_study_time: 'morning' | 'afternoon' | 'evening' | 'night';
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeCitation {
  source_kind?: 'document' | 'knowledge_item';
  document_id?: string;
  title: string;
  document_name?: string;
  category: string;
  section_title?: string | null;
  page_number?: number | null;
  source_reference: string;
  verification_status: VerificationStatus;
  effective_date?: string | null;
  similarity_score?: number;
}

export interface ChatConversation {
  id: string;
  title: string;
  last_message_at: string;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface ToolCallRecord {
  name: string;
  args?: Record<string, unknown>;
  ok?: boolean;
  resultCount?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  citations: KnowledgeCitation[];
  tool_calls?: ToolCallRecord[];
  suggested_prompts: string[];
  model_name?: string | null;
  created_at: string;
}

export interface KnowledgeItem {
  id: string;
  category: string;
  title: string;
  content: string;
  tags: string[];
  source_type: string;
  source_reference: string;
  verification_status: VerificationStatus;
  date_collected: string;
  last_updated_date: string;
  effective_date: string | null;
  expiry_date: string | null;
  conflict_note: string | null;
}

export interface CollegeDocument {
  id: string;
  file_name: string;
  title: string;
  mime_type: string;
  file_size_bytes: number;
  category: string;
  academic_year_id: string | null;
  chunk_size: number;
  chunk_overlap: number;
  total_chunks: number;
  processing_status: 'pending' | 'processing' | 'indexed' | 'failed';
  error_message: string | null;
  is_active: boolean;
  source_type: string;
  source_reference: string;
  verification_status: VerificationStatus;
  effective_date: string | null;
  expiry_date: string | null;
  date_collected: string;
  last_updated_date: string;
  created_at: string;
}

export interface RetrievedChunk {
  id: string;
  document_id: string;
  document_name: string;
  category: string;
  page_number: number | null;
  section_title: string | null;
  chunk_content: string;
  verification_status: VerificationStatus;
  effective_date: string | null;
  source_reference: string;
  similarity_score: number;
  combined_score: number;
}

export interface RagSettings {
  chunkSize: number;
  chunkOverlap: number;
  topK: number;
  minSimilarity: number;
  fallbackMessage: string;
}

export interface StudyProgress {
  totalTasks: number;
  completedTasks: number;
  progressPercent: number;
}

export interface StudyPlan {
  id: string;
  user_id: string;
  plan_title: string;
  course_name: string;
  semester_number: number;
  target_exam_date: string;
  duration_days: number;
  daily_available_hours: number;
  preferred_study_time: 'morning' | 'afternoon' | 'evening' | 'night';
  subjects: string[];
  difficult_subjects: string[];
  status: 'active' | 'completed' | 'archived';
  created_at: string;
  updated_at: string;
  progress?: StudyProgress;
}

export interface StudyTask {
  id: string;
  study_plan_id: string;
  user_id: string;
  day_number: number;
  day_label: string;
  task_date: string | null;
  subject_name: string;
  start_time: string;
  end_time: string;
  topic: string;
  activity: string;
  task_type: 'concept' | 'revision' | 'mock_exam' | 'practice';
  priority: 'High' | 'Medium' | 'Low';
  completed: boolean;
  completed_at: string | null;
  notes: string | null;
  sort_order: number;
}

export interface CampusEvent {
  id: string;
  title: string;
  slug: string | null;
  category: string;
  description: string;
  venue: string | null;
  start_date: string;
  end_date: string | null;
  registration_deadline: string | null;
  registration_url: string | null;
  organizer: string | null;
  eligibility: string | null;
  is_published?: boolean;
  verification_status: VerificationStatus;
  source_reference: string | null;
}

export interface CollegeAnnouncement {
  id: string;
  title: string;
  content: string;
  category: string;
  priority: 'normal' | 'important' | 'urgent';
  attachment_url: string | null;
  published_at: string;
  expires_at?: string | null;
  is_published?: boolean;
  verification_status: VerificationStatus;
  source_reference: string | null;
}

export interface AcademicYear {
  id: string;
  label?: string;
  year_label?: string;
  framework?: string;
  is_current: boolean;
}

export interface SemesterInfo {
  id: string;
  semester_number: number;
  title: string;
}

export interface SubjectItem {
  id: string;
  semester_id?: string;
  semesters?: { semester_number: number; title: string };
  semester_number?: number;
  subject_code: string;
  subject_name: string;
  subject_type: string;
  credits: number | null;
  ia_marks?: number | null;
  exam_marks?: number | null;
  course_outcomes: string[];
  units: Array<string | { unit_number: number; title: string; topics?: string }>;
  academic_year_id: string | null;
  verification_status: VerificationStatus;
  source_reference: string;
}

export interface FacultyMember {
  id: string;
  full_name: string;
  designation: string;
  qualification: string | null;
  email: string | null;
  phone: string | null;
  special_roles: string[];
  is_teaching: boolean;
  is_active: boolean;
  verification_status: VerificationStatus;
  source_reference: string | null;
}

export interface AcademicCalendarEntry {
  id: string;
  title: string;
  event_type: string;
  start_date: string | null;
  end_date: string | null;
  semester_number: number | null;
  description: string | null;
  verification_status: VerificationStatus;
  source_reference: string | null;
}

export interface ExaminationEntry {
  id: string;
  title: string;
  exam_type: string;
  exam_date: string | null;
  start_time: string | null;
  end_time: string | null;
  venue: string | null;
  content: string;
  verification_status: VerificationStatus;
  source_reference: string | null;
}

export interface AcademicResource {
  id: string;
  title: string;
  resource_type: string;
  semester_number: number | null;
  description: string | null;
  file_path: string | null;
  external_url: string | null;
  verification_status: VerificationStatus;
  source_reference: string;
}

export interface FacilityRecord {
  id: string;
  name: string;
  facility_type: string;
  title: string;
  content: string;
  timings: string | null;
  location: string | null;
  rules: string | null;
  availability_status: string;
  verification_status: VerificationStatus;
  source_reference: string;
}

export interface HostelInformation {
  id: string;
  hostel_name: string;
  eligibility: string;
  boys_hostel_available: boolean;
  estimated_capacity: string;
  annual_fee_inr: number | null;
  included_amenities: string[];
  curfew_timings: string;
  leave_policy: string;
  visitor_policy: string;
  required_documents: string[];
  warden_name: string | null;
  warden_contact: string | null;
  meal_timings: string | null;
  content: string;
  verification_status: VerificationStatus;
  source_reference: string;
}

export interface TransportRoute {
  id: string;
  route_name: string;
  area_covered: string;
  pickup_points: string[];
  morning_pickup_time: string;
  afternoon_drop_time: string;
  operating_days: string;
  fee_info: string;
  contact_info: string;
  verification_status: VerificationStatus;
  source_reference: string;
}

export interface SportsFacility {
  id: string;
  sport_name: string;
  sport_type: string;
  venue: string;
  equipment_provided: boolean;
  coaching_available: boolean;
  competition_levels: string[];
  content: string;
  verification_status: VerificationStatus;
  source_reference: string;
}

export interface CollegeRule {
  id: string;
  rule_group: string;
  category: string;
  title: string;
  content: string;
  penalty_info: string | null;
  verification_status: VerificationStatus;
  source_reference: string;
}

export interface AttendancePolicy {
  id: string;
  min_percentage: number;
  condonation_allowed: boolean;
  condonation_fee_inr: number | null;
  approval_authority: string;
  is_discretionary: boolean;
  title: string;
  content: string;
  verification_status: VerificationStatus;
  source_reference: string;
}

export interface CollegeHoursObject {
  days?: string;
  regular_timings?: string;
  timings?: string;
  daily_break?: string;
  weekly_holiday?: string;
}

export interface CollegeProfileData {
  id: string;
  college_name: string;
  short_name: string;
  address: string;
  website_url: string;
  university_name: string;
  principal_name: string;
  principal_qualification: string | null;
  contact_emails: string[];
  contact_phones: string[];
  working_hours: string | CollegeHoursObject | null;
  office_hours: string | CollegeHoursObject | null;
  verification_status: VerificationStatus;
  source_reference: string;
}

export interface AdminAnalyticsData {
  summary: {
    totalAiRequests: number;
    totalConversations: number;
    totalStudyPlans: number;
  };
  byFeature: Record<string, { count: number; avgLatencyMs: number }>;
  recentUsage: Array<{
    feature: string;
    model_name: string;
    latency_ms: number | null;
    status: string;
    created_at: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    entity_type: string;
    summary: string;
    created_at: string;
  }>;
}
