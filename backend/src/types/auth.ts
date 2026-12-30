import type { SupabaseClient } from '@supabase/supabase-js';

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

export interface AuthenticatedRequestContext {
  userId: string;
  email: string;
  accessToken: string;
  profile: UserProfile;
  supabase: SupabaseClient;
}
