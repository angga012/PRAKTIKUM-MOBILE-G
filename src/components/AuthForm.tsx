import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { Link, router } from "expo-router";

import { useAuth } from "@/contexts/AuthContexts";
import { useResponsive } from "@/hooks/use-responsive";

type AuthFormProps = {
  mode: "signIn" | "signUp";
};

export default function AuthForm({ mode }: AuthFormProps) {
  const { isCompact } = useResponsive();
  const isSignUp = mode === "signUp";
  const { action, clearError, error, signIn, signUp } = useAuth();
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  const [kampus, setKampus] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isBusy = isSubmitting || action !== null;

  function clearFeedback() {
    clearError();
    setSuccess(null);
    setValidationError(null);
  }

  async function handleSubmit() {
    if (isBusy) return;
    clearFeedback();

    const normalizedEmail = email.trim();
    if (isSignUp && !nama.trim()) {
      setValidationError("Nama wajib diisi.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setValidationError("Masukkan alamat email yang valid.");
      return;
    }
    if (isSignUp && !status.trim()) {
      setValidationError("Status wajib diisi.");
      return;
    }
    if (password.length < 6) {
      setValidationError("Kata sandi harus terdiri dari minimal 6 karakter.");
      return;
    }
    if (isSignUp && password !== confirmation) {
      setValidationError("Konfirmasi kata sandi tidak sama.");
      return;
    }

    setIsSubmitting(true);
    try {
      const errorMessage = isSignUp
        ? await signUp(normalizedEmail, password, {
          name: nama.trim(),
          status: status.trim(),
          campus: kampus.trim(),
        })
        : await signIn(normalizedEmail, password);

      if (errorMessage) {
        return;
      }

      if (isSignUp) {
        setSuccess("Pendaftaran berhasil. Silakan masuk menggunakan akun Anda.");
        router.replace("/sign-in");
      }
      // Jika mode signIn berhasil, session di AuthContext akan terupdate
      // dan RootNavigator di _layout.tsx akan otomatis membuka rute beranda.
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.outer}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          isCompact && { padding: 14 },
        ]}
      >
        <View style={[styles.card, isCompact && { padding: 18, borderRadius: 18 }]}>
          <Text style={styles.eyebrow}>SEWA ALAT BANGUNAN</Text>
          <Text style={[styles.title, isCompact && { fontSize: 24 }]}>
            {isSignUp ? "Buat akun" : "Selamat datang"}
          </Text>
          <Text style={styles.subtitle}>
            {isSignUp
              ? "Lengkapi data di bawah untuk mendaftar."
              : "Masuk untuk melanjutkan ke aplikasi."}
          </Text>

          {isSignUp && (
            <>
              <Text style={styles.label}>Nama</Text>
              <TextInput
                autoCapitalize="words"
                accessibilityLabel="Nama"
                onChangeText={(value) => {
                  setNama(value);
                  clearFeedback();
                }}
                placeholder="Nama lengkap"
                placeholderTextColor="#94A3B8"
                returnKeyType="next"
                style={styles.input}
                value={nama}
              />
            </>
          )}

          <Text style={styles.label}>Email</Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            accessibilityLabel="Email"
            keyboardType="email-address"
            onChangeText={(value) => {
              setEmail(value);
              clearFeedback();
            }}
            placeholder="nama@email.com"
            placeholderTextColor="#94A3B8"
            returnKeyType="next"
            style={styles.input}
            value={email}
          />

          {isSignUp && (
            <>
              <Text style={styles.label}>Status</Text>
              <TextInput
                autoCapitalize="words"
                accessibilityLabel="Status"
                onChangeText={(value) => {
                  setStatus(value);
                  clearFeedback();
                }}
                placeholder="Contoh: Mahasiswa / Pekerja / Umum"
                placeholderTextColor="#94A3B8"
                returnKeyType="next"
                style={styles.input}
                value={status}
              />

              <Text style={styles.label}>Kampus (Opsional)</Text>
              <TextInput
                autoCapitalize="words"
                accessibilityLabel="Kampus"
                onChangeText={(value) => {
                  setKampus(value);
                  clearFeedback();
                }}
                placeholder="Nama kampus (jika mahasiswa)"
                placeholderTextColor="#94A3B8"
                returnKeyType="next"
                style={styles.input}
                value={kampus}
              />
            </>
          )}

          <Text style={styles.label}>Kata sandi</Text>
          <View style={styles.passwordRow}>
            <TextInput
              autoCapitalize="none"
              autoComplete={isSignUp ? "new-password" : "current-password"}
              autoCorrect={false}
              spellCheck={false}
              accessibilityLabel="Kata sandi"
              onChangeText={(value) => {
                setPassword(value);
                clearFeedback();
              }}
              onSubmitEditing={() => {
                if (!isSignUp) void handleSubmit();
              }}
              placeholder="Minimal 6 karakter"
              placeholderTextColor="#94A3B8"
              returnKeyType={isSignUp ? "next" : "go"}
              secureTextEntry={!showPassword}
              style={styles.passwordInput}
              value={password}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
              }
              hitSlop={8}
              onPress={() => setShowPassword((prev) => !prev)}
              style={styles.eyeButton}
            >
              <Ionicons
                name={showPassword ? "eye-off-outline" : "eye-outline"}
                size={20}
                color="#64748B"
              />
            </Pressable>
          </View>

          {isSignUp && (
            <>
              <Text style={styles.label}>Konfirmasi kata sandi</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  accessibilityLabel="Konfirmasi kata sandi"
                  onChangeText={(value) => {
                    setConfirmation(value);
                    clearFeedback();
                  }}
                  onSubmitEditing={() => void handleSubmit()}
                  placeholder="Ulangi kata sandi"
                  placeholderTextColor="#94A3B8"
                  returnKeyType="go"
                  secureTextEntry={!showConfirmation}
                  style={styles.passwordInput}
                  value={confirmation}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    showConfirmation
                      ? "Sembunyikan konfirmasi kata sandi"
                      : "Tampilkan konfirmasi kata sandi"
                  }
                  hitSlop={8}
                  onPress={() => setShowConfirmation((prev) => !prev)}
                  style={styles.eyeButton}
                >
                  <Ionicons
                    name={showConfirmation ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color="#64748B"
                  />
                </Pressable>
              </View>
            </>
          )}

          {(validationError || error) && (
            <Text accessibilityRole="alert" style={styles.error}>
              {validationError || error}
            </Text>
          )}
          {success && <Text style={styles.success}>{success}</Text>}

          <Pressable
            accessibilityRole="button"
            disabled={isBusy}
            onPress={() => void handleSubmit()}
            style={({ pressed }) => [
              styles.button,
              (pressed || isBusy) && styles.buttonMuted,
            ]}
          >
            {isBusy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>
                {isSignUp ? "Daftar" : "Masuk"}
              </Text>
            )}
          </Pressable>

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              {isSignUp ? "Sudah punya akun? " : "Belum punya akun? "}
            </Text>
            <Link
              href={isSignUp ? "/sign-in" : "/sign-up"}
              onPress={clearError}
              style={styles.link}
            >
              {isSignUp ? "Masuk" : "Daftar"}
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    backgroundColor: "#F1F5F9",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 430,
    alignSelf: "center",
    padding: 24,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  eyebrow: {
    color: "#18181B",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
  },
  title: {
    marginTop: 12,
    color: "#172033",
    fontSize: 28,
    fontWeight: "700",
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 22,
    color: "#64748B",
    fontSize: 14,
  },
  label: {
    marginTop: 14,
    marginBottom: 7,
    color: "#334155",
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    minHeight: 48,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    color: "#172033",
    fontSize: 15,
  },
  passwordRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingLeft: 13,
    paddingRight: 8,
  },
  passwordInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    color: "#172033",
    fontSize: 15,
  },
  eyeButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  error: {
    marginTop: 14,
    color: "#B91C1C",
    fontSize: 13,
  },
  success: {
    marginTop: 14,
    color: "#15803D",
    fontSize: 13,
  },
  button: {
    minHeight: 48,
    marginTop: 22,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "#18181B",
  },
  buttonMuted: {
    opacity: 0.7,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 20,
  },
  footerText: {
    color: "#64748B",
    fontSize: 13,
  },
  link: {
    color: "#18181B",
    fontSize: 13,
    fontWeight: "700",
  },
  adminHintBox: {
    marginTop: 14,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "#D4D4D8",
  },
  adminHintText: {
    color: "#18181B",
    fontSize: 12,
    textAlign: "center",
  },
});