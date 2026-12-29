import type { Session } from "@supabase/supabase-js";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform } from "react-native";

import { supabase } from "@/lib/supabase";

export type UserRole = "admin" | "user";
export type SignUpProfile = { name: string; status: string; campus?: string };
type AuthAction = "signIn" | "signUp" | "signOut" | null;

type AuthContextValue = {
  session: Session | null;
  role: UserRole;
  isAdmin: boolean;
  isLoading: boolean;
  action: AuthAction;
  error: string | null;
  clearError: () => void;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string, profile: SignUpProfile) => Promise<string | null>;
  signOut: () => Promise<string | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const ADMIN_EMAIL = "admin@sewaalat.com";
const ADMIN_DEFAULT_PASS = "admin123";

function resolveUserRole(session: Session | null): UserRole {
  if (!session) return "user";
  const email = session.user.email?.toLowerCase();
  const appRole = session.user.app_metadata?.role;
  const userRole = session.user.user_metadata?.role;
  if (email === ADMIN_EMAIL || appRole === "admin" || userRole === "admin") {
    return "admin";
  }
  return "user";
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [action, setAction] = useState<AuthAction>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void supabase.realtime.setAuth(session?.access_token ?? null);
  }, [session?.access_token]);

  useEffect(() => {
    let isMounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      void supabase.realtime.setAuth(nextSession?.access_token ?? null);
      setSession(nextSession);
      setIsLoading(false);
    });

    void supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) return;
      if (data.session) {
        void supabase.realtime.setAuth(data.session.access_token);
        setSession(data.session);
      }
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const sync = (state: string | null | undefined) => {
      if (state === "active") void supabase.auth.startAutoRefresh();
      else void supabase.auth.stopAutoRefresh();
    };
    sync(AppState.currentState);
    const subscription = AppState.addEventListener("change", sync);
    return () => {
      subscription.remove();
      void supabase.auth.stopAutoRefresh();
    };
  }, []);

  async function runAuth(
    next: NonNullable<AuthAction>,
    request: () => Promise<void>,
  ) {
    setAction(next);
    setError(null);
    try {
      await request();
      return null;
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Terjadi kesalahan autentikasi.";
      setError(message);
      return message;
    } finally {
      setAction(null);
    }
  }

  const role = resolveUserRole(session);

  return (
    <AuthContext.Provider
      value={{
        session,
        role,
        isAdmin: role === "admin",
        isLoading,
        action,
        error,
        clearError: () => setError(null),
        signIn: (email, password) =>
          runAuth("signIn", async () => {
            const normalized = email.trim().toLowerCase();
            const { data, error: signInError } =
              await supabase.auth.signInWithPassword({
                email: normalized,
                password,
              });

            if (!signInError && data.session) {
              await supabase.realtime.setAuth(data.session.access_token);
              setSession(data.session);
              return;
            }

            // Jika admin bawaan belum dibuat di Supabase Auth, coba daftarkan otomatis.
            if (
              normalized === ADMIN_EMAIL &&
              password === ADMIN_DEFAULT_PASS
            ) {
              const { data: adminSignUpData, error: adminSignUpError } =
                await supabase.auth.signUp({
                  email: normalized,
                  password,
                  options: {
                    data: {
                      role: "admin",
                      name: "Administrator",
                      status: "Admin",
                      campus: "-",
                    },
                  },
                });

              if (!adminSignUpError && adminSignUpData.session) {
                await supabase.realtime.setAuth(
                  adminSignUpData.session.access_token,
                );
                setSession(adminSignUpData.session);
                return;
              }

              if (signInError) {
                throw new Error(
                  `Login admin gagal (${signInError.message}). Pastikan akun admin@sewaalat.com sudah dibuat & terkonfirmasi di Supabase Authentication -> Users.`,
                );
              }
            }

            if (signInError) throw signInError;
          }),
        signUp: (email, password, profile) =>
          runAuth("signUp", async () => {
            const normalized = email.trim().toLowerCase();
            if (normalized === ADMIN_EMAIL) {
              throw new Error(
                "Akun admin harus dibuat melalui Supabase Authentication.",
              );
            }
            const { data, error: signUpError } = await supabase.auth.signUp({
              email: normalized,
              password,
              options: {
                data: {
                  name: profile.name.trim(),
                  status: profile.status.trim(),
                  campus: profile.campus?.trim() ?? "",
                },
              },
            });
            if (signUpError) throw signUpError;
            if (data.session) {
              const { error: signOutError } = await supabase.auth.signOut();
              if (signOutError) throw signOutError;
            }
          }),
        signOut: () =>
          runAuth("signOut", async () => {
            const { error: signOutError } = await supabase.auth.signOut();
            if (signOutError) throw signOutError;
            await supabase.realtime.setAuth(null);
            setSession(null);
          }),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth harus digunakan di dalam AuthProvider.");
  return value;
}
