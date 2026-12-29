"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Mail, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { AuthUser } from "@/lib/auth";

export function AuthSheet({
  onClose,
  onEmail,
  onGoogle,
  onComplete,
  usesLocalFallback,
}: {
  onClose: () => void;
  onEmail: (email: string, createAccount?: boolean) => Promise<AuthUser | null>;
  onGoogle: () => Promise<AuthUser | null>;
  onComplete: (user: AuthUser) => void;
  usesLocalFallback: boolean;
}) {
  const [email, setEmail] = useState("");
  const [mode, setMode] = useState<"signin" | "create">("signin");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const continueWithEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const user = await onEmail(email, mode === "create");
      if (user) onComplete(user);
      else setNotice(`Check ${email.trim()} for your sign-in link.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open your profile.");
    } finally {
      setBusy(false);
    }
  };

  const continueWithGoogle = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const user = await onGoogle();
      if (user) onComplete(user);
      else setNotice("Opening Google sign-in…");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open your profile.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        className="sheet-backdrop auth-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.section
          className="auth-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-sheet-title"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 30, stiffness: 300 }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          onDragEnd={(_, info) => { if (info.offset.y > 110) onClose(); }}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="modal-grabber" aria-hidden="true" />
          <div className="auth-sheet-heading">
            <div>
              <span className="modal-eyebrow">YOUR TECHTUBE PROFILE</span>
              <h2 id="auth-sheet-title">{mode === "signin" ? "Welcome back." : "Create your profile."}</h2>
            </div>
            <button className="icon-action close-action" onClick={onClose} aria-label="Close sign in">
              <X size={20} />
            </button>
          </div>
          <p>Save your reading list and keep your Tech Shots activity together. You can keep browsing as a guest.</p>
          <div className="auth-mode-toggle" role="group" aria-label="Account action">
            <button aria-pressed={mode === "signin"} onClick={() => { setMode("signin"); setNotice(null); }}>
              {usesLocalFallback ? "Open local profile" : "Sign in"}
            </button>
            <button aria-pressed={mode === "create"} onClick={() => { setMode("create"); setNotice(null); }}>
              {usesLocalFallback ? "Create local profile" : "Create account"}
            </button>
          </div>
          <form onSubmit={(event) => void continueWithEmail(event)} className="auth-form">
            <label htmlFor="auth-email">Email address</label>
            <div className="auth-email-input">
              <Mail size={18} />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => { setEmail(event.target.value); setNotice(null); }}
                placeholder="you@example.com"
              />
            </div>
            <button className="auth-primary-button" type="submit" disabled={busy}>
              {usesLocalFallback
                ? mode === "signin" ? "Open Local Test Profile" : "Create Local Test Profile"
                : mode === "signin" ? "Continue with email" : "Create account"}
              <ArrowRight size={17} />
            </button>
            {notice && <p className="auth-success" role="status">{notice}</p>}
          </form>
          <button className="auth-google-button" onClick={() => void continueWithGoogle()} disabled={busy}>
            <span className="google-letter" aria-hidden="true">G</span>
            {usesLocalFallback ? "Create a local demo profile (not Google)" : "Continue with Google"}
          </button>
          <p className="auth-fallback-note">
            {usesLocalFallback
              ? "Local Device Account (Test Mode — saved on this browser). No email is sent, no Google sign-in occurs, and this profile does not verify your identity."
              : "Sign-in is handled by the configured account provider."}
          </p>
          {error && <p className="auth-error" role="alert">{error}</p>}
        </motion.section>
      </motion.div>
    </AnimatePresence>
  );
}
