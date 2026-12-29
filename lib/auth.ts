export type AuthUser = {
  id: string;
  email: string;
  name: string;
  provider: "email" | "google-demo";
  createdAt: string;
};

export interface AuthAdapter {
  restore(): AuthUser | null;
  signInWithEmail(email: string): Promise<AuthUser>;
  signInWithGoogle(): Promise<AuthUser>;
  signOut(): Promise<void>;
  syncProfile?(userId: string, data: unknown): Promise<void>;
}

const SESSION_KEY = "techtube:auth-session:v1";

function readSession(): AuthUser | null {
  try {
    const stored = localStorage.getItem(SESSION_KEY);
    if (!stored) return null;
    const user: unknown = JSON.parse(stored);
    if (
      !user ||
      typeof user !== "object" ||
      typeof (user as AuthUser).id !== "string" ||
      typeof (user as AuthUser).email !== "string" ||
      typeof (user as AuthUser).name !== "string" ||
      typeof (user as AuthUser).createdAt !== "string" ||
      !["email", "google-demo"].includes((user as AuthUser).provider)
    ) return null;
    return user as AuthUser;
  } catch {
    return null;
  }
}

function persistSession(user: AuthUser): AuthUser {
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  return user;
}

export const localAuthAdapter: AuthAdapter = {
  restore: readSession,
  async signInWithEmail(email) {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error("Enter a valid email address.");
    }
    const name = normalizedEmail.split("@")[0]?.replace(/[._-]+/g, " ") || "TechTube reader";
    return persistSession({
      id: `local:${normalizedEmail}`,
      email: normalizedEmail,
      name: name.replace(/\b\w/g, (letter) => letter.toUpperCase()),
      provider: "email",
      createdAt: new Date().toISOString(),
    });
  },
  async signInWithGoogle() {
    return persistSession({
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
