"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  getAuthAdapter,
  isSupabaseAuthConfigured,
  localAuthAdapter,
  type AuthAdapter,
  type AuthUser,
} from "@/lib/auth";

type AuthContextValue = {
  user: AuthUser | null;
  ready: boolean;
  usesLocalFallback: boolean;
  signInWithEmail: (email: string, createAccount?: boolean) => Promise<AuthUser | null>;
  signInWithGoogle: () => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
  syncProfile: (data: unknown) => Promise<boolean>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  adapter = getAuthAdapter(),
}: {
  children: ReactNode;
  adapter?: AuthAdapter;
}) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);
  const [usesLocalFallback, setUsesLocalFallback] = useState(
    () => adapter === localAuthAdapter || !isSupabaseAuthConfigured(),
  );

  useEffect(() => {
    let active = true;
    const setAuthUser = (nextUser: AuthUser | null) => {
      setUser(nextUser);
      setUsesLocalFallback(
        adapter === localAuthAdapter ||
          !isSupabaseAuthConfigured() ||
          Boolean(nextUser?.id.startsWith("local:")),
      );
    };
    const unsubscribe = adapter.onAuthStateChange?.((nextUser) => {
      if (active) setAuthUser(nextUser);
    });
    void Promise.resolve()
      .then(() => adapter.restore())
      .then((nextUser) => {
        if (active) setAuthUser(nextUser);
      })
      .catch(() => {
        if (active) setAuthUser(null);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [adapter]);

  const signInWithEmail = useCallback(async (email: string, createAccount = false) => {
    const nextUser = await adapter.signInWithEmail(email, createAccount);
    if (nextUser) {
      setUser(nextUser);
      setUsesLocalFallback(
        adapter === localAuthAdapter ||
          !isSupabaseAuthConfigured() ||
          Boolean(nextUser.id.startsWith("local:")),
      );
    }
    return nextUser;
  }, [adapter]);

  const signInWithGoogle = useCallback(async () => {
    const nextUser = await adapter.signInWithGoogle();
    if (nextUser) {
      setUser(nextUser);
      setUsesLocalFallback(
        adapter === localAuthAdapter ||
          !isSupabaseAuthConfigured() ||
          Boolean(nextUser.id.startsWith("local:")),
      );
    }
    return nextUser;
  }, [adapter]);

  const signOut = useCallback(async () => {
    try {
      await adapter.signOut();
    } finally {
      setUser(null);
      setUsesLocalFallback(
        adapter === localAuthAdapter || !isSupabaseAuthConfigured(),
      );
    }
  }, [adapter]);

  const syncProfile = useCallback(async (data: unknown) => {
    if (!user || !adapter.syncProfile) return false;
    await adapter.syncProfile(user.id, data);
    return true;
  }, [adapter, user]);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    ready,
    usesLocalFallback,
    signInWithEmail,
    signInWithGoogle,
    signOut,
    syncProfile,
  }), [ready, signInWithEmail, signInWithGoogle, signOut, syncProfile, user, usesLocalFallback]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
