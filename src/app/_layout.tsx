import { Stack } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { AlatProvider } from "@/contexts/AlatContext";
import { AuthProvider, useAuth } from "@/contexts/AuthContexts";
import { ChatProvider } from "@/contexts/ChatContext";
import { FavoritesProvider } from "@/contexts/FavoritesContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { ReviewProvider } from "@/contexts/ReviewContext";
import { SewaProvider } from "@/contexts/SewaContext";

function RootNavigator() {
  const { isAdmin, isLoading, session } = useAuth();

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#18181B" />
      </View>
    );
  }

  const isAuthenticated = session !== null;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Protected guard={isAuthenticated}>
        <Stack.Screen name="index" options={{ title: "Beranda" }} />
        <Stack.Screen name="disukai" options={{ title: "Disukai" }} />
        <Stack.Screen name="pesanan" options={{ title: "Riwayat Sewa" }} />
        <Stack.Screen name="detail" options={{ title: "Detail Alat" }} />
        <Stack.Screen name="explore" />
        <Stack.Screen name="profil" options={{ title: "Profil" }} />
        <Stack.Screen name="notifications" options={{ title: "Notifikasi" }} />
        <Stack.Screen name="document" options={{ title: "Pilih Dokumen" }} />
        <Stack.Screen name="loading" />
      </Stack.Protected>
      <Stack.Protected guard={isAuthenticated && isAdmin}>
        <Stack.Screen name="admin" options={{ title: "Panel Admin" }} />
      </Stack.Protected>
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <AlatProvider>
          <SewaProvider>
            <ReviewProvider>
              <ChatProvider>
                <FavoritesProvider>
                  <RootNavigator />
                </FavoritesProvider>
              </ChatProvider>
            </ReviewProvider>
          </SewaProvider>
        </AlatProvider>
      </NotificationProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
  },
});
