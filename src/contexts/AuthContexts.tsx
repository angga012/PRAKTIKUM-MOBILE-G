import type { Session, User } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform } from "react-native";

import { supabase } from "@/lib/supabase";

export type UserRole = "admin" | "user";

export type SignUpProfile = {
  name: string;
  status: string;
  campus?: string;
};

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
  signUp: (
    email: string,
    password: string,
    profile: SignUpProfile,
  ) => Promise<string | null>;
  signOut: () => Promise<string | null>;
};

const ADMIN_EMAIL = "admin@sewaalat.com";
const ADMIN_PASS = "admin123";
const ADMIN_SESSION_KEY = "local_admin_session_v1";

const AuthContext = createContext<AuthContextValue | null>(null);

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Terjadi kesalahan autentikasi.";
}

function createLocalAdminSession(): Session {
  const user: User = {
    id: "local-admin-001",
    aud: "authenticated",
    role: "authenticated",
    email: ADMIN_EMAIL,
    app_metadata: { provider: "email", role: "admin" },
    user_metadata: {
      role: "admin",
      name: "Administrator",
      status: "Admin",
      campus: "-",
    },
    created_at: new Date().toISOString(),
  };

  return {
    access_token: "local-admin-token",
    refresh_token: "local-admin-refresh",
    expires_in: 3600 * 24 * 30,
    token_type: "bearer",
    user,
  };
}

async function getStoredAdminSession(): Promise<Session | null> {
  try {
    const raw =
      Platform.OS === "web"
        ? typeof localStorage !== "undefined"
          ? localStorage.getItem(ADMIN_SESSION_KEY)
          : null
        : await SecureStore.getItemAsync(ADMIN_SESSION_KEY);
    return raw === "1" ? createLocalAdminSession() : null;
  } catch {
    return null;
  }
}

async function setStoredAdminSession(active: boolean): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") {
        if (active) {
          localStorage.setItem(ADMIN_SESSION_KEY, "1");
        } else {
          localStorage.removeItem(ADMIN_SESSION_KEY);
        }
      }
      return;
    }

    if (active) {
      await SecureStore.setItemAsync(ADMIN_SESSION_KEY, "1");
    } else {
      await SecureStore.deleteItemAsync(ADMIN_SESSION_KEY);
    }
  } catch {
    // Abaikan kegagalan storage agar alur auth tetap berjalan
  }
}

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
    if (session?.access_token && session.user.id !== "local-admin-001") {
      void supabase.realtime.setAuth(session.access_token);
    }
  }, [session?.access_token, session?.user.id]);

  useEffect(() => {
    let isMounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      if (nextSession) {
        void supabase.realtime.setAuth(nextSession.access_token);
        setSession(nextSession);
        setIsLoading(false);
      } else {
        void getStoredAdminSession().then((adminSession) => {
          if (isMounted) {
            setSession(adminSession);
            setIsLoading(false);
          }
        });
      }
    });

    void Promise.all([supabase.auth.getSession(), getStoredAdminSession()])
      .then(async ([{ data, error: sessionError }, adminSession]) => {
        if (!isMounted) return;
        if (sessionError) throw sessionError;
        if (data.session) {
          void supabase.realtime.setAuth(data.session.access_token);
          setSession(data.session);
          setIsLoading(false);
          return;
        }
        if (adminSession) {
          const { data: reAuth } = await supabase.auth.signInWithPassword({
            email: ADMIN_EMAIL,
            password: ADMIN_PASS,
          });
          if (!isMounted) return;
          if (reAuth.session) {
            await setStoredAdminSession(false);
            void supabase.realtime.setAuth(reAuth.session.access_token);
            setSession(reAuth.session);
            setIsLoading(false);
            return;
          }
        }
        setSession(adminSession);
        setIsLoading(false);
      })
      .catch((sessionError: unknown) => {
        if (!isMounted) return;
        setError(getErrorMessage(sessionError));
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSignIn(
    email: string,
    password: string,
  ): Promise<string | null> {
    setAction("signIn");
    setError(null);

    try {
      const normalized = email.trim().toLowerCase();

      if (normalized === ADMIN_EMAIL) {
        if (password !== ADMIN_PASS) {
          const msg = "Kata sandi admin salah.";
          setError(msg);
          return msg;
        }

        const { data: adminSignInData, error: adminSignInError } =
          await supabase.auth.signInWithPassword({
            email: normalized,
            password,
          });

        if (!adminSignInError && adminSignInData.session) {
          await setStoredAdminSession(false);
          setSession(adminSignInData.session);
          return null;
        }

        // Jika akun admin belum dibuat di Supabase Auth, coba daftarkan otomatis
        const { data: adminSignUpData } = await supabase.auth.signUp({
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

        if (adminSignUpData.session) {
          await setStoredAdminSession(false);
          setSession(adminSignUpData.session);
          return null;
        }

        // Fallback lokal agar admin tetap bisa masuk bila konfirmasi email Supabase aktif
        await setStoredAdminSession(true);
        setSession(createLocalAdminSession());
        return null;
      }

      const { error: requestError } = await supabase.auth.signInWithPassword({
        email: normalized,
        password,
      });

      if (requestError) {
        setError(requestError.message);
        return requestError.message;
      }

      await setStoredAdminSession(false);
      return null;
    } catch (requestError: unknown) {
      const message = getErrorMessage(requestError);
      setError(message);
      return message;
    } finally {
      setAction(null);
    }
  }

  async function handleSignUp(
    email: string,
    password: string,
    profile: SignUpProfile,
  ): Promise<string | null> {
    setAction("signUp");
    setError(null);

    try {
      if (email.trim().toLowerCase() === ADMIN_EMAIL) {
        const msg =
          "Akun admin tidak perlu mendaftar. Silakan langsung masuk di halaman Login.";
        setError(msg);
        return msg;
      }

      const { data, error: requestError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: profile.name.trim(),
            status: profile.status.trim(),
            campus: profile.campus?.trim() || "",
          },
        },
      });

      if (requestError) {
        setError(requestError.message);
        return requestError.message;
      }

      // Pastikan sesi tidak langsung aktif setelah daftar agar user masuk lewat halaman Sign In
      if (data.session) {
        await supabase.auth.signOut();
      }

      return null;
    } catch (requestError: unknown) {
      const message = getErrorMessage(requestError);
      setError(message);
      return message;
    } finally {
      setAction(null);
    }
  }

  async function handleSignOut(): Promise<string | null> {
    setAction("signOut");
    setError(null);

    try {
      await setStoredAdminSession(false);
      const { error: requestError } = await supabase.auth.signOut();
      setSession(null);

      if (requestError) {
        setError(requestError.message);
        return requestError.message;
      }
      return null;
    } catch (requestError: unknown) {
      const message = getErrorMessage(requestError);
      setError(message);
      return message;
    } finally {
      setAction(null);
    }
  }

  const role = resolveUserRole(session);

  const value: AuthContextValue = {
    session,
    role,
    isAdmin: role === "admin",
    isLoading,
    action,
    error,
    clearError: () => setError(null),
    signIn: handleSignIn,
    signUp: handleSignUp,
    signOut: handleSignOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider.");
  }
  return value;
}
