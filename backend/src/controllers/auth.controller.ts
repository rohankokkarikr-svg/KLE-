import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { createUserSupabaseClient, getSupabasePublicClient } from '../config/supabase.js';
import type { UserProfile } from '../types/auth.js';
import { AppError, sendSuccess } from '../utils/http.js';

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!env.isSupabaseConfigured) {
      throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase is not configured yet.');
    }

    const { email, password, full_name, semester_number, division, usn } = req.body as {
      email: string;
      password: string;
      full_name: string;
      semester_number: number;
      division: 'A' | 'B' | 'C';
      usn?: string;
    };

    const supabase = getSupabasePublicClient();

    // Note: database trigger handle_new_user() strictly forces role = 'student'
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${env.FRONTEND_URL}/login`,
        data: {
          full_name: full_name.trim(),
          semester_number,
          division,
          usn: usn ? usn.trim().toUpperCase() : null,
        },
      },
    });

    if (error) {
      throw new AppError(400, 'REGISTRATION_FAILED', error.message);
    }

    let profile: UserProfile | null = null;
    if (data.session?.access_token && data.user?.id) {
      const userClient = createUserSupabaseClient(data.session.access_token);
      const { data: profileData } = await userClient
        .from('profiles')
        .select(
          'id, email, full_name, role, usn, course_id, semester_number, division, phone, preferred_study_time, avatar_url, is_active, created_at, updated_at'
        )
        .eq('id', data.user.id)
        .single<UserProfile>();
      profile = profileData ?? null;
    }

    sendSuccess(
      res,
      {
        user: data.user
          ? { id: data.user.id, email: data.user.email }
          : null,
        session: data.session
          ? {
              access_token: data.session.access_token,
              refresh_token: data.session.refresh_token,
              expires_at: data.session.expires_at,
            }
          : null,
        profile,
        requiresEmailVerification: !data.session,
      },
      201
    );
  } catch (error) {
    next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!env.isSupabaseConfigured) {
      throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase is not configured yet.');
    }

    const { email, password } = req.body as { email: string; password: string };
    const supabase = getSupabasePublicClient();

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error || !data.session || !data.user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', error?.message ?? 'Invalid email or password.');
    }

    const userClient = createUserSupabaseClient(data.session.access_token);
    const { data: profile, error: profileError } = await userClient
      .from('profiles')
      .select(
        'id, email, full_name, role, usn, course_id, semester_number, division, phone, preferred_study_time, avatar_url, is_active, created_at, updated_at'
      )
      .eq('id', data.user.id)
      .single<UserProfile>();

    if (profileError || !profile) {
      throw new AppError(403, 'PROFILE_NOT_FOUND', 'User profile could not be retrieved.');
    }

    if (!profile.is_active) {
      await userClient.auth.signOut();
      throw new AppError(
        403,
        'ACCOUNT_DISABLED',
        'Your account has been deactivated. Please contact the college office.'
      );
    }

    sendSuccess(res, {
      user: { id: data.user.id, email: data.user.email },
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at,
      },
      profile,
    });
  } catch (error) {
    next(error);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.auth) {
      throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    await req.auth.supabase.auth.signOut();
    sendSuccess(res, { loggedOut: true });
  } catch (error) {
    next(error);
  }
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!env.isSupabaseConfigured) {
      throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase is not configured yet.');
    }

    const { email } = req.body as { email: string };
    const supabase = getSupabasePublicClient();

    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${env.FRONTEND_URL}/reset-password`,
    });

    // Always return uniform success message to prevent email enumeration
    sendSuccess(res, {
      message: 'If an account exists for that email, a password reset link has been sent.',
    });
  } catch (error) {
    next(error);
  }
}

export function getMe(req: Request, res: Response): void {
  if (!req.auth) {
    throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated.');
  }

  sendSuccess(res, {
    user: { id: req.auth.userId, email: req.auth.email },
    profile: req.auth.profile,
  });
}

export async function updateMyProfile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth) {
      throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const updates = req.body as {
      full_name?: string;
      semester_number?: number;
      division?: 'A' | 'B' | 'C';
      usn?: string | null;
      phone?: string | null;
      preferred_study_time?: 'morning' | 'afternoon' | 'evening' | 'night';
    };

    const { data: updated, error } = await req.auth.supabase
      .from('profiles')
      .update(updates)
      .eq('id', req.auth.userId)
      .select(
        'id, email, full_name, role, usn, course_id, semester_number, division, phone, preferred_study_time, avatar_url, is_active, created_at, updated_at'
      )
      .single<UserProfile>();

    if (error || !updated) {
      throw new AppError(400, 'PROFILE_UPDATE_FAILED', error?.message ?? 'Failed to update profile.');
    }

    sendSuccess(res, { profile: updated });
  } catch (error) {
    next(error);
  }
}
