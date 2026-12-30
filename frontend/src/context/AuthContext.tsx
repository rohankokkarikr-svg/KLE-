import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getSupabaseClient, isSupabaseEnvReady } from '../lib/supabaseClient';
import { apiRequest } from '../services/apiClient';
import type { AppRole, UserProfile } from '../types';

export interface SignUpPayload {
  email: string;
  password: string;
  full_name: string;
  semester_number: number;
  division: 'A' | 'B' | 'C';
  usn?: string;
}

export interface AuthContextValue {
  userId: string | null;
  email: string | null;
  profile: UserProfile | null;
  role: AppRole | null;
  loading: boolean;
  isAuthenticated: boolean;
  isSupabaseReady: boolean;
  signIn: (email: string, password: string) => Promise<UserProfile>;
  signUp: (payload: SignUpPayload) => Promise<{ requiresEmailVerification: boolean }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  refreshProfile: () => Promise<UserProfile | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadAuthenticatedProfile = useCallback(async (uid: string): Promise<UserProfile | null> => {
    try {
      const data = await apiRequest<{ profile: UserProfile }>('/auth/me');
      setProfile(data.profile);
      return data.profile;
    } catch {
      // Fallback to direct RLS-protected profile lookup when backend API isn't running locally
      const supabase = getSupabaseClient();
      const { data: row } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', uid)
        .single<UserProfile>();
      setProfile(row ?? null);
      return row ?? null;
    }
  }, []);

  const syncAuthState = useCallback(async () => {
    if (!isSupabaseEnvReady) {
      setUserId(null);
      setEmail(null);
      setProfile(null);
      setLoading(false);
      return;
    }

    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.auth.getClaims();

      const claims = data?.claims as Record<string, unknown> | undefined;
      const sub = typeof claims?.sub === 'string' ? claims.sub : null;
      const claimEmail = typeof claims?.email === 'string' ? claims.email : null;
      const isAnonymous = claims?.is_anonymous === true;

      if (error || !sub || isAnonymous) {
        setUserId(null);
        setEmail(null);
        setProfile(null);
        return;
      }

      setUserId(sub);
      setEmail(claimEmail);
      await loadAuthenticatedProfile(sub);
    } catch {
      setUserId(null);
      setEmail(null);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [loadAuthenticatedProfile]);

  useEffect(() => {
    void syncAuthState();

    if (!isSupabaseEnvReady) {
      return;
    }

    const supabase = getSupabaseClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user || session.user.is_anonymous) {
        setUserId(null);
        setEmail(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      setUserId(session.user.id);
      setEmail(session.user.email ?? null);
      void loadAuthenticatedProfile(session.user.id).finally(() => setLoading(false));
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadAuthenticatedProfile, syncAuthState]);

  const signIn = useCallback(
    async (userEmail: string, password: string): Promise<UserProfile> => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: userEmail.trim(),
        password,
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? 'Invalid email or password.');
      }

      setUserId(data.user.id);
      setEmail(data.user.email ?? userEmail);
      const loaded = await loadAuthenticatedProfile(data.user.id);
      if (!loaded) {
        throw new Error('Account profile could not be loaded.');
      }
      if (!loaded.is_active) {
        await supabase.auth.signOut();
        setUserId(null);
        setEmail(null);
        setProfile(null);
        throw new Error('Your account is currently deactivated. Contact the college administrator.');
      }
      return loaded;
    },
    [loadAuthenticatedProfile]
  );

  const signUp = useCallback(
    async (payload: SignUpPayload): Promise<{ requiresEmailVerification: boolean }> => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: {
            full_name: payload.full_name.trim(),
            semester_number: payload.semester_number,
            division: payload.division,
            usn: payload.usn?.trim().toUpperCase() || null,
          },
        },
      });

      if (error) {
        throw new Error(error.message);
      }

      if (data.session && data.user) {
        setUserId(data.user.id);
        setEmail(data.user.email ?? payload.email);
        await loadAuthenticatedProfile(data.user.id);
      }

      return { requiresEmailVerification: !data.session };
    },
    [loadAuthenticatedProfile]
  );

  const signOut = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Proceed with local Supabase sign-out even if backend is unreachable
    }
    if (isSupabaseEnvReady) {
      await getSupabaseClient().auth.signOut();
    }
    setUserId(null);
    setEmail(null);
    setProfile(null);
  }, []);

  const requestPasswordReset = useCallback(async (targetEmail: string) => {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resetPasswordForEmail(targetEmail.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      throw new Error(error.message);
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      throw new Error(error.message);
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    if (!userId) return null;
    return loadAuthenticatedProfile(userId);
  }, [loadAuthenticatedProfile, userId]);

  const value = useMemo<AuthContextValue>(
    () => ({
      userId,
      email,
      profile,
      role: profile?.role ?? null,
      loading,
      isAuthenticated: Boolean(userId && profile && profile.is_active),
      isSupabaseReady: isSupabaseEnvReady,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      updatePassword,
      refreshProfile,
    }),
    [
      userId,
      email,
      profile,
      loading,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      updatePassword,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
