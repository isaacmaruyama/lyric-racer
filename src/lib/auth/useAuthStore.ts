"use client";

import { create } from "zustand";
import type { User } from "@supabase/supabase-js";
import { getSupabaseClient } from "../supabase/client";
import { upsertMyDisplayName } from "../progress/repository";

export function getDisplayNameFromUser(user: User | null): string {
  if (!user) return "";
  const metaName =
    typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name.trim()
      : "";
  if (metaName) return metaName;
  if (user.email) return user.email.split("@")[0];
  return "Player";
}

interface AuthState {
  user: User | null;
  displayName: string;
  isInitialized: boolean;
  isConfigured: boolean;
  initialize: () => void;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (params: {
    email: string;
    password: string;
    displayName: string;
  }) => Promise<{ error: string | null; needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
}

let subscriptionInitialized = false;

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  displayName: "",
  isInitialized: false,
  isConfigured: true,

  initialize: () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ isInitialized: true, isConfigured: false, user: null, displayName: "" });
      return;
    }

    if (subscriptionInitialized) return;
    subscriptionInitialized = true;

    supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user ?? null;
      set({
        user,
        displayName: getDisplayNameFromUser(user),
        isInitialized: true,
        isConfigured: true,
      });
    });

    supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      set({
        user,
        displayName: getDisplayNameFromUser(user),
        isInitialized: true,
        isConfigured: true,
      });
    });
  },

  signIn: async (email, password) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { error: "Supabase is not configured." };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      return { error: error.message };
    }

    const user = data.user ?? null;
    set({
      user,
      displayName: getDisplayNameFromUser(user),
      isInitialized: true,
    });

    return { error: null };
  },

  signUp: async ({ email, password, displayName }) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        error: "Supabase is not configured.",
        needsEmailConfirmation: false,
      };
    }

    const cleanName = displayName.trim();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: cleanName },
      },
    });

    if (error) {
      return { error: error.message, needsEmailConfirmation: false };
    }

    const user = data.user ?? null;
    const hasSession = Boolean(data.session);

    if (user && hasSession) {
      set({
        user,
        displayName: getDisplayNameFromUser(user),
        isInitialized: true,
      });
      if (cleanName) {
        await upsertMyDisplayName(user.id, cleanName);
      }
      return { error: null, needsEmailConfirmation: false };
    }

    return { error: null, needsEmailConfirmation: true };
  },

  signOut: async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    set({ user: null, displayName: "" });
  },
}));
