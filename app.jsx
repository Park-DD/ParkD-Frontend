import { ClerkProvider } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { resourceCache } from '@clerk/expo/resource-cache';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import HomeScreen from './src/screens/HomeScreen';

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

export default function App() {
  if (!publishableKey) {
    return (
      <SafeAreaProvider>
        <View style={styles.configurationMessage}>
          <Text style={styles.configurationTitle}>Clerk configuration required</Text>
          <Text style={styles.configurationDetail}>
            Add EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY to your local environment file, then restart Expo.
          </Text>
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      {/* Keep Clerk and safe-area state above all screens, including native auth components. */}
      <ClerkProvider
        publishableKey={publishableKey}
        tokenCache={tokenCache}
        __experimental_resourceCache={Platform.OS === 'web' ? undefined : resourceCache}
      >
        <HomeScreen />
      </ClerkProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  configurationMessage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
    backgroundColor: '#f3f4f6',
  },
  configurationTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  configurationDetail: {
    color: '#374151',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
});
