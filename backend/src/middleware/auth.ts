import type { NextFunction, Request, Response } from 'express';
import { createUserSupabaseClient, getSupabasePublicClient } from '../config/supabase.js';
import { env } from '../config/env.js';
import type { AppRole, AuthenticatedRequestContext, UserProfile } from '../types/auth.js';
import { AppError } from '../utils/http.js';

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedRequestContext;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    if (!env.isSupabaseConfigured) {
      throw new AppError(
        503,
        'SUPABASE_NOT_CONFIGURED',
        'Supabase authentication environment variables are not configured on the server.'
      );
    }

    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.');
    }

    const publicClient = getSupabasePublicClient();

    let userId: string | undefined;
    let email = '';

    // Verify JWT claims locally via JWKS (when asymmetric keys enabled) or Auth server fallback
    const { data: claimsData, error: claimsError } = await publicClient.auth.getClaims(token);

    if (!claimsError && claimsData?.claims) {
      const claims = claimsData.claims as Record<string, unknown>;
      if (claims.is_anonymous === true) {
        throw new AppError(401, 'UNAUTHORIZED', 'Anonymous sessions are not permitted.');
      }
      userId = typeof claims.sub === 'string' ? claims.sub : undefined;
      email = typeof claims.email === 'string' ? claims.email : '';
    } else {
      const { data: userData, error: userError } = await publicClient.auth.getUser(token);
      if (userError || !userData.user) {
        throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired authentication token.');
      }
      if (userData.user.is_anonymous) {
        throw new AppError(401, 'UNAUTHORIZED', 'Anonymous sessions are not permitted.');
      }
      userId = userData.user.id;
      email = userData.user.email ?? '';
    }

    if (!userId) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated subject missing from token.');
    }

    // Create RLS-scoped Supabase client acting as the authenticated user
    const userSupabase = createUserSupabaseClient(token);

    const { data: profile, error: profileError } = await userSupabase
      .from('profiles')
      .select(
        'id, email, full_name, role, usn, course_id, semester_number, division, phone, preferred_study_time, avatar_url, is_active, created_at, updated_at'
      )
      .eq('id', userId)
      .single<UserProfile>();

    if (profileError) {
      if (profileError.code === 'PGRST116') {
        throw new AppError(
          403,
          'PROFILE_NOT_FOUND',
          'User profile record was not found.'
        );
      }
      console.error('Auth profile lookup failed:', profileError);
      throw new AppError(
        503,
        'AUTH_PROFILE_LOOKUP_FAILED',
        `Unable to verify user profile: ${profileError.message}`
      );
    }

    if (!profile) {
      throw new AppError(
        403,
        'PROFILE_NOT_FOUND',
        'User profile record was not found or cannot be accessed.'
      );
    }

    if (!profile.is_active) {
      throw new AppError(
        403,
        'ACCOUNT_DISABLED',
        'Your CampusGenie account is currently deactivated. Contact the college administrator.'
      );
    }

    req.auth = {
      userId,
      email: email || profile.email,
      accessToken: token,
      profile,
      supabase: userSupabase,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...allowedRoles: AppRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      return;
    }

    if (!allowedRoles.includes(req.auth.profile.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          `Access denied. Required role: ${allowedRoles.join(' or ')}.`
        )
      );
      return;
    }

    next();
  };
}
