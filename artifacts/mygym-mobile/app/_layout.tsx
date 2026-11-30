import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { MemberAuthScreen } from '@/components/MemberAuthScreen';
import {
  MemberApiError,
  MemberGym,
  MemberProfile,
  memberRequest,
  withMemberGym,
} from '@/lib/member-api';
import { MemberGymProvider } from '@/lib/member-gym-context';
import { useColors } from '@/hooks/useColors';

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();
const clerkPublishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

function SignedInNavigation() {
  return (
    <Stack screenOptions={{ headerBackTitle: 'Back' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="member-qr"
        options={{ headerShown: false, presentation: 'card' }}
      />
    </Stack>
  );
}

function MemberAppGate() {
  const { isLoaded, isSignedIn, getToken, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [selectedGym, setSelectedGym] = useState<MemberGym | null>(null);
  const gymsQuery = useQuery({
    queryKey: ['member', 'gyms'],
    queryFn: () => memberRequest<MemberGym[]>(getToken, '/member/gyms'),
    enabled: isLoaded && Boolean(isSignedIn),
    retry: false,
    staleTime: 60_000,
  });
  useEffect(() => {
    if (!isSignedIn) {
      setSelectedGym(null);
      queryClient.removeQueries({ queryKey: ['member'] });
    }
  }, [isSignedIn, queryClient]);
  useEffect(() => {
    const gyms = gymsQuery.data;
    if (!gyms) return;
    if (selectedGym && !gyms.some((gym) => gym.id === selectedGym.id)) {
      setSelectedGym(null);
    } else if (!selectedGym && gyms.length === 1) {
      setSelectedGym(gyms[0]);
    }
  }, [gymsQuery.data, selectedGym]);
  const profileQuery = useQuery({
    queryKey: ['member', selectedGym?.id, 'me'],
    queryFn: () =>
      memberRequest<MemberProfile>(
        getToken,
        withMemberGym('/member/me', selectedGym!.id),
      ),
    enabled: isLoaded && Boolean(isSignedIn) && Boolean(selectedGym),
    retry: false,
    staleTime: 60_000,
  });

  if (!isLoaded) {
    return <CenteredMessage label="Loading your member account…" />;
  }
  if (!isSignedIn) {
    return <MemberAuthScreen />;
  }
  if (gymsQuery.isPending) {
    return <CenteredMessage label="Finding your gym…" />;
  }
  if (gymsQuery.error) {
    return (
      <AccessErrorScreen
        title="Could not find your gym access"
        message={gymsQuery.error instanceof Error ? gymsQuery.error.message : 'Check your connection and try again.'}
        buttonLabel="Try again"
        onPress={() => void gymsQuery.refetch()}
      />
    );
  }
  if (gymsQuery.data?.length === 0) {
    return (
      <AccessErrorScreen
        title="Membership link needed"
        message="No active member record matched your verified sign-in. Ask reception to confirm the email on your member record."
        buttonLabel="Sign out"
        onPress={() => void signOut()}
      />
    );
  }
  if (!selectedGym && (gymsQuery.data?.length ?? 0) > 1) {
    return (
      <MemberGymPicker
        gyms={gymsQuery.data ?? []}
        onSelect={(gym) => setSelectedGym(gym)}
      />
    );
  }
  if (!selectedGym) {
    return <CenteredMessage label="Opening your member account…" />;
  }
  if (profileQuery.isPending) {
    return <CenteredMessage label={`Connecting to ${selectedGym.name}…`} />;
  }
  if (profileQuery.error || !profileQuery.data) {
    const error = profileQuery.error;
    const needsMemberLink =
      error instanceof MemberApiError &&
      ['member_account_unlinked', 'member_access_unavailable', 'member_inactive'].includes(error.code ?? '');
    return (
      <AccessErrorScreen
        title={needsMemberLink ? 'Membership link needed' : `Could not connect to ${selectedGym.name}`}
        message={needsMemberLink
          ? 'Ask reception to confirm the email address on your member record, then sign in again.'
          : error instanceof Error ? error.message : 'Check your connection and try again.'}
        buttonLabel={needsMemberLink ? 'Sign out' : 'Try again'}
        onPress={() => {
          if (needsMemberLink) void signOut();
          else void profileQuery.refetch();
        }}
      />
    );
  }
  const switchGym = () => {
    queryClient.removeQueries({
      queryKey: ['member'],
      predicate: (query) => query.queryKey[1] !== 'gyms',
    });
    setSelectedGym(null);
  };
  return (
    <MemberGymProvider value={{ gym: selectedGym, gymCount: gymsQuery.data?.length ?? 1, switchGym }}>
      <SignedInNavigation />
    </MemberGymProvider>
  );
}

function MemberGymPicker({
  gyms,
  onSelect,
}: {
  gyms: MemberGym[];
  onSelect: (gym: MemberGym) => void;
}) {
  const colors = useColors();
  return (
    <View style={[styles.gymPicker, { backgroundColor: colors.background }]}>
      <Text style={[styles.gymPickerEyebrow, { color: colors.accentForeground }]}>MEMBER ACCESS</Text>
      <Text style={[styles.gymPickerTitle, { color: colors.foreground }]}>Choose your gym</Text>
      <Text style={[styles.gymPickerCopy, { color: colors.mutedForeground }]}>
        Your sign-in matched member records at these active gyms.
      </Text>
      <View style={styles.gymPickerList}>
        {gyms.map((gym) => (
          <Pressable
            key={gym.id}
            accessibilityRole="button"
            onPress={() => onSelect(gym)}
            style={({ pressed }) => [
              styles.gymOption,
              { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
            ]}
          >
            <Text style={[styles.gymOptionName, { color: colors.foreground }]}>{gym.name}</Text>
            <Text style={[styles.gymOptionHint, { color: colors.mutedForeground }]}>Open member account</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function AccessErrorScreen({
  title,
  message,
  buttonLabel,
  onPress,
}: {
  title: string;
  message: string;
  buttonLabel: string;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <View style={[styles.errorScreen, { backgroundColor: colors.background }]}>
      <View style={[styles.errorIcon, { backgroundColor: colors.warm }]}>
        <Text style={{ color: colors.gold, fontSize: 20 }}>!</Text>
      </View>
      <Text style={[styles.errorTitle, { color: colors.foreground }]}>{title}</Text>
      <Text style={[styles.errorCopy, { color: colors.mutedForeground }]}>{message}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          styles.errorButton,
          { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <Text style={[styles.errorButtonText, { color: colors.primaryForeground }]}>{buttonLabel}</Text>
      </Pressable>
    </View>
  );
}

function CenteredMessage({ label }: { label: string }) {
  const colors = useColors();
  return (
    <View style={[styles.loadingScreen, { backgroundColor: colors.background }]}>
      <ActivityIndicator color={colors.primary} />
      <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>{label}</Text>
    </View>
  );
}

function AppProviders() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <KeyboardProvider>
              <MemberAppGate />
            </KeyboardProvider>
          </GestureHandlerRootView>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  if (!clerkPublishableKey) {
    return (
      <SafeAreaProvider>
        <View style={styles.loadingScreen}>
          <Text style={styles.configTitle}>Finish member app setup</Text>
          <Text style={styles.configText}>
            Add EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY and EXPO_PUBLIC_API_BASE_URL to the app environment, then restart Expo.
          </Text>
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <ClerkProvider publishableKey={clerkPublishableKey} tokenCache={tokenCache}>
      <AppProviders />
    </ClerkProvider>
  );
}

const styles = StyleSheet.create({
  loadingScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12, backgroundColor: '#F7F8F5' },
  loadingText: { fontSize: 12, textAlign: 'center' },
  errorScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  errorIcon: { width: 48, height: 48, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  errorTitle: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  errorCopy: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 9, maxWidth: 340 },
  errorButton: { minWidth: 120, minHeight: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 20 },
  errorButtonText: { fontSize: 12, fontWeight: '700' },
  gymPicker: { flex: 1, justifyContent: 'center', padding: 28 },
  gymPickerEyebrow: { fontSize: 10, letterSpacing: 1.4, fontWeight: '700', textAlign: 'center' },
  gymPickerTitle: { fontSize: 25, letterSpacing: -0.7, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  gymPickerCopy: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 8, maxWidth: 330, alignSelf: 'center' },
  gymPickerList: { gap: 10, marginTop: 24, width: '100%', maxWidth: 420, alignSelf: 'center' },
  gymOption: { minHeight: 68, borderWidth: 1, borderRadius: 17, paddingHorizontal: 16, justifyContent: 'center' },
  gymOptionName: { fontSize: 14, fontWeight: '700' },
  gymOptionHint: { fontSize: 10, marginTop: 4 },
  configTitle: { fontSize: 22, color: '#1D2B26', fontWeight: '700', textAlign: 'center' },
  configText: { fontSize: 12, lineHeight: 18, color: '#5C6861', textAlign: 'center', maxWidth: 330, marginTop: 8 },
});
