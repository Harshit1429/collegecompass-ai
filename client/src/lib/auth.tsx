import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { firebaseEnabled, getFirebaseAuth } from "./firebase";
import { DEMO_KEY, get } from "./api";
import type { Profile } from "./types";

interface Me {
  user: { uid: string; email?: string; role: "student" | "admin"; demo: boolean };
  profile: Profile | null;
}

interface AuthCtx {
  mode: "firebase" | "demo";
  ready: boolean;
  signedIn: boolean;
  me: Me | undefined;
  meLoading: boolean;
  refreshMe: () => Promise<unknown>;
  signInEmail: (email: string, password: string) => Promise<void>;
  registerEmail: (name: string, email: string, password: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signInDemo: (name: string, email: string) => void;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

const demoId = (email: string) => {
  let h = 0;
  for (const c of email.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `demo-${h.toString(36)}`;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const mode = firebaseEnabled ? "firebase" : "demo";
  const qc = useQueryClient();
  const [ready, setReady] = useState(mode === "demo");
  const [signedIn, setSignedIn] = useState(mode === "demo" ? Boolean(localStorage.getItem(DEMO_KEY)) : false);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => {
      setSignedIn(Boolean(u));
      setReady(true);
      qc.invalidateQueries();
    });
  }, [qc]);

  const meQuery = useQuery({ queryKey: ["me"], queryFn: () => get<Me>("/me"), enabled: ready && signedIn, retry: 1 });

  const signInEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(getFirebaseAuth()!, email, password);
  }, []);
  const registerEmail = useCallback(async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(getFirebaseAuth()!, email, password);
    await updateProfile(cred.user, { displayName: name });
  }, []);
  const signInGoogle = useCallback(async () => {
    await signInWithPopup(getFirebaseAuth()!, new GoogleAuthProvider());
  }, []);
  const signInDemo = useCallback(
    (name: string, email: string) => {
      localStorage.setItem(DEMO_KEY, JSON.stringify({ id: demoId(email), email, name }));
      setSignedIn(true);
      qc.invalidateQueries();
    },
    [qc],
  );
  const logout = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (auth) await signOut(auth);
    localStorage.removeItem(DEMO_KEY);
    setSignedIn(false);
    qc.clear();
  }, [qc]);

  const value = useMemo<AuthCtx>(
    () => ({
      mode,
      ready,
      signedIn,
      me: meQuery.data,
      meLoading: meQuery.isLoading,
      refreshMe: () => meQuery.refetch(),
      signInEmail,
      registerEmail,
      signInGoogle,
      signInDemo,
      logout,
    }),
    [mode, ready, signedIn, meQuery, signInEmail, registerEmail, signInGoogle, signInDemo, logout],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}

export const demoName = () => {
  try {
    return (JSON.parse(localStorage.getItem(DEMO_KEY) ?? "{}") as { name?: string }).name;
  } catch {
    return undefined;
  }
};
