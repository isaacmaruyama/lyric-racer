"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { useAuthStore } from "@/lib/auth/useAuthStore";

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/";
  }
  return raw;
}

function AuthFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));

  const { user, isInitialized, isConfigured, initialize, signIn, signUp } =
    useAuthStore();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    if (isInitialized && user) {
      router.replace(nextPath);
    }
  }, [isInitialized, user, nextPath, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg("Enter both your email and password.");
      return;
    }

    if (mode === "signup" && password.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "signin") {
        const { error } = await signIn(email, password);
        if (error) {
          setErrorMsg(error);
        } else {
          router.replace(nextPath);
        }
      } else {
        const { error, needsEmailConfirmation } = await signUp({
          email,
          password,
          displayName: displayName.trim() || email.split("@")[0],
        });
        if (error) {
          setErrorMsg(error);
        } else if (needsEmailConfirmation) {
          setSuccessMsg(
            "Account created. Check your email inbox to confirm your address, then sign in."
          );
          setMode("signin");
        } else {
          router.replace(nextPath);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-ink-line/15 bg-paper-bg/85 backdrop-blur-[2px]">
        <div className="max-w-3xl mx-auto px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1 font-mono text-xs text-ink-muted hover:text-ink transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </Link>
            <span className="h-4 w-px bg-ink-line/20" aria-hidden="true" />
            <BrandMark size="sm" />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-md w-full mx-auto px-5 py-12 sm:py-16">
        <div className="ruled-sheet masking-tape border border-ink-line rounded-sm shadow-paper p-6 sm:p-8 sm:pl-14 space-y-6">
          <div className="space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
              Player logbook
            </p>
            <h1 className="font-serif text-3xl font-bold text-ink">
              {mode === "signin" ? "Sign in" : "Create account"}
            </h1>
            <p className="text-sm text-ink-soft">
              Save scores, recall streaks, and song history across sessions.
            </p>
          </div>

          {!isConfigured && (
            <div className="p-3 bg-redpen-wash border border-redpen/40 rounded-[2px] font-mono text-xs text-redpen">
              Supabase environment variables are missing. Configure{" "}
              <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to enable accounts.
            </div>
          )}

          {/* Tabs */}
          <div className="flex gap-2 border-b border-ink-line/20 pb-3">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setErrorMsg(null);
              }}
              className={`px-3 py-1 font-mono text-xs font-semibold rounded-[2px] border transition ${
                mode === "signin"
                  ? "bg-marker-soft border-ink-line text-ink"
                  : "bg-transparent border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setErrorMsg(null);
              }}
              className={`px-3 py-1 font-mono text-xs font-semibold rounded-[2px] border transition ${
                mode === "signup"
                  ? "bg-marker-soft border-ink-line text-ink"
                  : "bg-transparent border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {mode === "signup" && (
              <div className="space-y-1">
                <label
                  htmlFor="auth-display-name"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted"
                >
                  Display name
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="How you appear on score sheets"
                  className="w-full px-1 py-2 bg-transparent border-0 border-b-2 border-ink-line/35 font-serif text-base text-ink placeholder:text-ink-faint focus:outline-none focus:border-redpen transition"
                />
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="auth-email"
                className="block font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-1 py-2 bg-transparent border-0 border-b-2 border-ink-line/35 font-serif text-base text-ink placeholder:text-ink-faint focus:outline-none focus:border-redpen transition"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="auth-password"
                className="block font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "At least 6 characters" : "••••••••"}
                className="w-full px-1 py-2 bg-transparent border-0 border-b-2 border-ink-line/35 font-mono text-base text-ink placeholder:text-ink-faint focus:outline-none focus:border-redpen transition"
              />
            </div>

            {errorMsg && (
              <div className="p-2.5 bg-redpen-wash border border-redpen/50 rounded-[2px] font-mono text-xs text-redpen">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="p-2.5 bg-forest-wash border border-forest/50 rounded-[2px] font-mono text-xs text-forest flex items-start gap-2">
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="w-full px-5 py-2.5 bg-ink hover:bg-redpen text-paper-sheet font-mono text-sm font-semibold rounded-[2px] border border-ink-line shadow-paper-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition disabled:opacity-50"
            >
              {submitting
                ? "Working..."
                : mode === "signin"
                  ? "Sign in"
                  : "Create account"}
            </button>
          </form>

          <p className="font-mono text-[11px] text-ink-muted pt-2 border-t border-dashed border-ink-line/20">
            Playing as a guest still works without an account—your progress just won&apos;t be saved between sessions.
          </p>
        </div>
      </main>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center font-mono text-xs text-ink-muted">
          Loading...
        </div>
      }
    >
      <AuthFormContent />
    </Suspense>
  );
}
