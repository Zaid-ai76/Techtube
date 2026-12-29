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
  localAuthAdapter,
  type AuthAdapter,
  type AuthUser,
} from "@/lib/auth";

type AuthContextValue = {
  user: AuthUser | null;
  ready: boolean;
  usesLocalFallback: boolean;
  signInWithEmail: (email: string) => Promise<AuthUser>;
  signInWithGoogle: () => Promise<AuthUser>;
  signOut: () => Promise<void>;
  syncProfile: (data: unknown) => Promise<boolean>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  adapter = localAuthAdapter,
}: {
  children: ReactNode;
  adapter?: AuthAdapter;
}) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        setUser(adapter.restore());
      } catch {
        setUser(null);
      } finally {
        setReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, [adapter]);

  const signInWithEmail = useCallback(async (email: string) => {
    const nextUser = await adapter.signInWithEmail(email);
    setUser(nextUser);
    return nextUser;
  }, [adapter]);

  const signInWithGoogle = useCallback(async () => {
    const nextUser = await adapter.signInWithGoogle();
    setUser(nextUser);
    return nextUser;
  }, [adapter]);

  const signOut = useCallback(async () => {
    await adapter.signOut();
    setUser(null);
  }, [adapter]);

  const syncProfile = useCallback(async (data: unknown) => {
    if (!user || !adapter.syncProfile) return false;
    await adapter.syncProfile(user.id, data);
    return true;
  }, [adapter, user]);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    ready,
    usesLocalFallback: adapter === localAuthAdapter,
    signInWithEmail,
    signInWithGoogle,
    signOut,
    syncProfile,
  }), [adapter, ready, signInWithEmail, signInWithGoogle, signOut, syncProfile, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
