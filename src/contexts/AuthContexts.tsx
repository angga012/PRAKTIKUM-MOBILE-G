import type { Session } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform } from "react-native";

import { supabase } from "@/lib/supabase";

export type UserRole = "admin" | "user";
export type SignUpProfile = { name: string; status: string; campus?: string };
export type UserProfile = {
  name: string;
  status: string;
  campus: string;
  kabupaten: string;
  kecamatan: string;
  kelurahan: string;
  alamatDetail: string;
  avatarUrl: string | null;
};
type AuthAction = "signIn" | "signUp" | "signOut" | null;

type AuthContextValue = {
  session: Session | null;
  role: UserRole;
  isAdmin: boolean;
  profile: UserProfile;
  isLoading: boolean;
  action: AuthAction;
  error: string | null;
  clearError: () => void;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string, profile: SignUpProfile) => Promise<string | null>;
  signOut: () => Promise<string | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const ADMIN_EMAIL = "admin@sewaalat.com";
const ADMIN_DEFAULT_PASS = "admin123";
const AVATAR_CACHE_PREFIX = "user_avatar_v1_";

async function readAvatarCache(userId: string): Promise<string | null> {
  const key = `${AVATAR_CACHE_PREFIX}${userId}`;
  try {
    if (Platform.OS === "web") {
      return typeof localStorage !== "undefined"
        ? localStorage.getItem(key)
        : null;
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeAvatarCache(
  userId: string,
  avatarUrl: string | null,
): Promise<void> {
  const key = `${AVATAR_CACHE_PREFIX}${userId}`;
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage === "undefined") return;
      if (avatarUrl) localStorage.setItem(key, avatarUrl);
      else localStorage.removeItem(key);
      return;
    }
    if (avatarUrl) {
      if (avatarUrl.length <= 1800) {
        await SecureStore.setItemAsync(key, avatarUrl);
      }
    } else {
      await SecureStore.deleteItemAsync(key);
    }
  } catch {
    // Abaikan kegagalan cache lokal
  }
}

function buildProfileFromSession(
  session: Session | null,
  role: UserRole,
): UserProfile {
  const metadata = session?.user.user_metadata ?? {};
  const fallbackName =
    role === "admin"
      ? "Administrator"
      : session?.user.email?.split("@")[0] || "Pengguna";
  const name =
    typeof metadata.name === "string" && metadata.name.trim().length > 0
      ? metadata.name.trim()
      : fallbackName;
  const status =
    typeof metadata.status === "string" && metadata.status.trim().length > 0
      ? metadata.status.trim()
      : role === "admin"
        ? "Admin"
        : "-";
  const campus =
    typeof metadata.campus === "string" && metadata.campus.trim().length > 0
      ? metadata.campus.trim()
      : "-";
  const kabupaten =
    typeof metadata.kabupaten === "string" ? metadata.kabupaten.trim() : "";
  const kecamatan =
    typeof metadata.kecamatan === "string" ? metadata.kecamatan.trim() : "";
  const kelurahan =
    typeof metadata.kelurahan === "string" ? metadata.kelurahan.trim() : "";
  const alamatDetail =
    typeof metadata.alamat_detail === "string"
      ? metadata.alamat_detail.trim()
      : "";
  const avatarUrl =
    typeof metadata.avatar_url === "string" &&
    metadata.avatar_url.trim().length > 0
      ? metadata.avatar_url.trim()
      : null;

  return {
    name,
    status,
    campus,
    kabupaten,
    kecamatan,
    kelurahan,
    alamatDetail,
    avatarUrl,
  };
}

function isMissingProfileColError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; message?: unknown };
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  return (
    code === "42703" ||
    code === "PGRST204" ||
    message.includes("schema cache") ||
    (message.includes("column") && message.includes("does not exist"))
  );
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
  const [profile, setProfile] = useState<UserProfile>({
    name: "Pengguna",
    status: "-",
    campus: "-",
    kabupaten: "",
    kecamatan: "",
    kelurahan: "",
    alamatDetail: "",
    avatarUrl: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [action, setAction] = useState<AuthAction>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void supabase.realtime.setAuth(session?.access_token ?? null);
  }, [session?.access_token]);

  useEffect(() => {
    const nextRole = resolveUserRole(session);
    const base = buildProfileFromSession(session, nextRole);
    setProfile(base);

    if (!session?.user.id) return;
    let active = true;
    const userId = session.user.id;

    void readAvatarCache(userId).then((cachedAvatar) => {
      if (!active || !cachedAvatar) return;
      setProfile((prev) =>
        prev.avatarUrl ? prev : { ...prev, avatarUrl: cachedAvatar },
      );
    });

    void (async () => {
      let { data, error: profileErr } = await supabase
        .from("profiles")
        .select(
          "name, status, campus, kabupaten, kecamatan, kelurahan, alamat_detail, avatar_url",
        )
        .eq("id", userId)
        .maybeSingle();

      if (profileErr && isMissingProfileColError(profileErr)) {
        const legacyRes = await supabase
          .from("profiles")
          .select("name, status, campus, avatar_url")
          .eq("id", userId)
          .maybeSingle();
        data = legacyRes.data as typeof data;
        profileErr = legacyRes.error;
      }

      if (!active || profileErr || !data) return;
      const row = data as {
        name?: string | null;
        status?: string | null;
        campus?: string | null;
        kabupaten?: string | null;
        kecamatan?: string | null;
        kelurahan?: string | null;
        alamat_detail?: string | null;
        avatar_url?: string | null;
      };
      setProfile((prev) => ({
        name:
          typeof row.name === "string" && row.name.trim().length > 0
            ? row.name.trim()
            : prev.name,
        status:
          typeof row.status === "string" && row.status.trim().length > 0
            ? row.status.trim()
            : prev.status,
        campus:
          typeof row.campus === "string" && row.campus.trim().length > 0
            ? row.campus.trim()
            : prev.campus,
        kabupaten:
          typeof row.kabupaten === "string" && row.kabupaten.trim().length > 0
            ? row.kabupaten.trim()
            : prev.kabupaten,
        kecamatan:
          typeof row.kecamatan === "string" && row.kecamatan.trim().length > 0
            ? row.kecamatan.trim()
            : prev.kecamatan,
        kelurahan:
          typeof row.kelurahan === "string" && row.kelurahan.trim().length > 0
            ? row.kelurahan.trim()
            : prev.kelurahan,
        alamatDetail:
          typeof row.alamat_detail === "string" &&
          row.alamat_detail.trim().length > 0
            ? row.alamat_detail.trim()
            : prev.alamatDetail,
        avatarUrl:
          typeof row.avatar_url === "string" &&
          row.avatar_url.trim().length > 0
            ? row.avatar_url.trim()
            : prev.avatarUrl,
      }));
    })();

    return () => {
      active = false;
    };
  }, [session]);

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

  const updateProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      if (!session?.user.id) {
        throw new Error("Sesi pengguna tidak ditemukan.");
      }

      const nextName =
        updates.name !== undefined
          ? updates.name.trim() || profile.name
          : profile.name;
      const nextStatus =
        updates.status !== undefined
          ? updates.status.trim() || "-"
          : profile.status;
      const nextCampus =
        updates.campus !== undefined
          ? updates.campus.trim() || "-"
          : profile.campus;
      const nextKabupaten =
        updates.kabupaten !== undefined
          ? updates.kabupaten.trim()
          : profile.kabupaten;
      const nextKecamatan =
        updates.kecamatan !== undefined
          ? updates.kecamatan.trim()
          : profile.kecamatan;
      const nextKelurahan =
        updates.kelurahan !== undefined
          ? updates.kelurahan.trim()
          : profile.kelurahan;
      const nextAlamatDetail =
        updates.alamatDetail !== undefined
          ? updates.alamatDetail.trim()
          : profile.alamatDetail;
      const nextAvatarUrl =
        updates.avatarUrl !== undefined ? updates.avatarUrl : profile.avatarUrl;

      const nextProfile: UserProfile = {
        name: nextName,
        status: nextStatus,
        campus: nextCampus,
        kabupaten: nextKabupaten,
        kecamatan: nextKecamatan,
        kelurahan: nextKelurahan,
        alamatDetail: nextAlamatDetail,
        avatarUrl: nextAvatarUrl,
      };

      // Update UI & local cache immediately
      setProfile(nextProfile);
      await writeAvatarCache(session.user.id, nextAvatarUrl);

      // Keep JWT user_metadata compact: only store avatar_url in JWT if it's null or short URL
      const canStoreAvatarInJwt =
        nextAvatarUrl === null ||
        nextAvatarUrl.startsWith("http") ||
        nextAvatarUrl.length <= 4096;

      const existingMeta = session.user.user_metadata ?? {};
      const nextMeta: Record<string, unknown> = {
        ...existingMeta,
        name: nextName,
        status: nextStatus,
        campus: nextCampus,
        kabupaten: nextKabupaten,
        kecamatan: nextKecamatan,
        kelurahan: nextKelurahan,
        alamat_detail: nextAlamatDetail,
      };
      if (canStoreAvatarInJwt) {
        nextMeta.avatar_url = nextAvatarUrl;
      } else {
        delete nextMeta.avatar_url;
      }

      const { data: authData, error: authUpdateErr } =
        await supabase.auth.updateUser({
          data: nextMeta,
        });
      if (authUpdateErr) {
        throw new Error(authUpdateErr.message);
      }
      if (authData.user) {
        setSession((prev) =>
          prev ? { ...prev, user: authData.user } : prev,
        );
      }

      let { error: dbErr } = await supabase
        .from("profiles")
        .upsert(
          {
            id: session.user.id,
            email: session.user.email ?? "",
            name: nextName,
            status: nextStatus,
            campus: nextCampus,
            kabupaten: nextKabupaten,
            kecamatan: nextKecamatan,
            kelurahan: nextKelurahan,
            alamat_detail: nextAlamatDetail,
            avatar_url: nextAvatarUrl,
            role: resolveUserRole(session),
          },
          { onConflict: "id" },
        );

      if (dbErr && isMissingProfileColError(dbErr)) {
        const legacyRes = await supabase
          .from("profiles")
          .upsert(
            {
              id: session.user.id,
              email: session.user.email ?? "",
              name: nextName,
              status: nextStatus,
              campus: nextCampus,
              avatar_url: nextAvatarUrl,
              role: resolveUserRole(session),
            },
            { onConflict: "id" },
          );
        dbErr = legacyRes.error;
      }

      if (dbErr) {
        throw new Error(dbErr.message);
      }
    },
    [profile, session],
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        role,
        isAdmin: role === "admin",
        profile,
        isLoading,
        action,
        error,
        clearError: () => setError(null),
        updateProfile,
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
