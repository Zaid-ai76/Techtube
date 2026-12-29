import { createBrowserClient } from "@supabase/ssr";
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  provider: "email" | "google" | "google-demo";
  createdAt: string;
  accessToken?: string;
};

export interface AuthAdapter {
  restore(): AuthUser | null | Promise<AuthUser | null>;
  signInWithEmail(email: string, createAccount?: boolean): Promise<AuthUser | null>;
  signInWithGoogle(): Promise<AuthUser | null>;
  signOut(): Promise<void>;
  onAuthStateChange?(listener: (user: AuthUser | null) => void): () => void;
  syncProfile?(userId: string, data: unknown): Promise<void>;
}

const SESSION_KEY = "techtube:auth-session:v1";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
const hasSupabaseConfig = Boolean(supabaseUrl && supabaseAnonKey);

let supabaseClient: ReturnType<typeof createBrowserClient> | null = null;

function getSupabaseClient() {
  if (!hasSupabaseConfig || !supabaseUrl || !supabaseAnonKey) return null;
  if (!supabaseClient) {
    supabaseClient = createBrowserClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        flowType: "pkce",
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    });
  }
  return supabaseClient;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function getStatus(error: unknown): number | undefined {
  const record = asRecord(error);
  return typeof record?.status === "number" ? record.status : undefined;
}

function isAuthUnavailable(error: unknown): boolean {
  const status = getStatus(error);
  return status === 401 || status === 403;
}

function userFromSession(session: Session | null): AuthUser | null {
  if (!session?.user) return null;
  return userFromSupabaseUser(session.user, session.access_token);
}

function userFromSupabaseUser(user: User, accessToken?: string): AuthUser {
  const metadata = user.user_metadata;
  const metadataName =
    (typeof metadata.full_name === "string" && metadata.full_name) ||
    (typeof metadata.name === "string" && metadata.name);
  const email = user.email ?? "";
  const providerName = user.app_metadata.provider;
  return {
    id: user.id,
    email,
    name: metadataName || email.split("@")[0] || "TechTube reader",
    provider: providerName === "google" ? "google" : "email",
    createdAt: user.created_at || new Date().toISOString(),
    ...(accessToken ? { accessToken } : {}),
  };
}

function readLocalSession(): AuthUser | null {
  try {
    const stored = localStorage.getItem(SESSION_KEY);
    if (!stored) return null;
    const user: unknown = JSON.parse(stored);
    const record = asRecord(user);
    if (
      !record ||
      typeof record.id !== "string" ||
      typeof record.email !== "string" ||
      typeof record.name !== "string" ||
      typeof record.createdAt !== "string" ||
      !["email", "google-demo"].includes(String(record.provider))
    ) return null;
    return {
      id: record.id,
      email: record.email,
      name: record.name,
      provider: record.provider as AuthUser["provider"],
      createdAt: record.createdAt,
    };
  } catch {
    return null;
  }
}

function persistLocalSession(user: AuthUser): AuthUser {
  const localUser = { ...user };
  delete localUser.accessToken;
  localStorage.setItem(SESSION_KEY, JSON.stringify(localUser));
  return localUser;
}

export const localAuthAdapter: AuthAdapter = {
  restore: readLocalSession,
  async signInWithEmail(email) {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error("Enter a valid email address.");
    }
    const name = normalizedEmail.split("@")[0]?.replace(/[._-]+/g, " ") || "TechTube reader";
    return persistLocalSession({
      id: `local:${normalizedEmail}`,
      email: normalizedEmail,
      name: name.replace(/\b\w/g, (letter) => letter.toUpperCase()),
      provider: "email",
      createdAt: new Date().toISOString(),
    });
  },
  async signInWithGoogle() {
    return persistLocalSession({
      id: "local:google-demo",
      email: "google-demo@techtube.local",
      name: "Google demo profile",
      provider: "google-demo",
      createdAt: new Date().toISOString(),
    });
  },
  async signOut() {
    localStorage.removeItem(SESSION_KEY);
  },
};

export const supabaseAuthAdapter: AuthAdapter = {
  async restore() {
    const client = getSupabaseClient();
    if (!client) return localAuthAdapter.restore();
    try {
      const { data, error } = await client.auth.getSession();
      if (error) {
        if (isAuthUnavailable(error)) return localAuthAdapter.restore();
        throw error;
      }
      return userFromSession(data.session) ?? localAuthAdapter.restore();
    } catch (error) {
      if (isAuthUnavailable(error)) return localAuthAdapter.restore();
      throw error;
    }
  },
  async signInWithEmail(email, createAccount = false) {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error("Enter a valid email address.");
    }
    const client = getSupabaseClient();
    if (!client) return localAuthAdapter.signInWithEmail(normalizedEmail, createAccount);
    try {
      const { error } = await client.auth.signInWithOtp({
        email: normalizedEmail,
        options: {
          emailRedirectTo: window.location.origin,
          shouldCreateUser: createAccount,
        },
      });
      if (error) {
        if (isAuthUnavailable(error)) return localAuthAdapter.signInWithEmail(normalizedEmail, createAccount);
        throw error;
      }
      return null;
    } catch (error) {
      if (isAuthUnavailable(error)) return localAuthAdapter.signInWithEmail(normalizedEmail, createAccount);
      throw error;
    }
  },
  async signInWithGoogle() {
    const client = getSupabaseClient();
    if (!client) return localAuthAdapter.signInWithGoogle();
    try {
      const { data, error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin },
      });
      if (error) {
        if (isAuthUnavailable(error)) return localAuthAdapter.signInWithGoogle();
        throw error;
      }
      if (!data.url) throw new Error("Supabase did not return a Google sign-in URL.");
      window.location.assign(data.url);
      return null;
    } catch (error) {
      if (isAuthUnavailable(error)) return localAuthAdapter.signInWithGoogle();
      throw error;
    }
  },
  async signOut() {
    const client = getSupabaseClient();
    if (!client) return localAuthAdapter.signOut();
    let signOutError: unknown = null;
    try {
      const { error } = await client.auth.signOut({ scope: "local" });
      signOutError = error;
    } catch (error) {
      signOutError = error;
    } finally {
      await localAuthAdapter.signOut();
    }
    if (signOutError && !isAuthUnavailable(signOutError)) throw signOutError;
  },
  onAuthStateChange(listener) {
    const client = getSupabaseClient();
    if (!client) return () => undefined;
    const { data } = client.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      listener(userFromSession(session));
    });
    return () => data.subscription.unsubscribe();
  },
  async syncProfile(_userId, data) {
    const client = getSupabaseClient();
    const record = asRecord(data);
    if (!client || !record) return;
    const { error } = await client.auth.updateUser({ data: record });
    if (error && !isAuthUnavailable(error)) throw error;
  },
};

export function getAuthAdapter(): AuthAdapter {
  return hasSupabaseConfig ? supabaseAuthAdapter : localAuthAdapter;
}

export function isSupabaseAuthConfigured(): boolean {
  return hasSupabaseConfig;
}
