import { Pressable, StyleSheet, Text, View } from 'react-native';
import { UserProfileView } from '@clerk/expo/native-components';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ClerkProfileSettings({ onBack }) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <Text style={styles.title}>Account</Text>
        <Pressable
          accessibilityLabel="Close account settings"
          accessibilityRole="button"
          hitSlop={12}
          onPress={onBack}
          style={styles.closeButton}
        >
          <Text style={styles.closeText}>×</Text>
        </Pressable>
      </View>
      <UserProfileView isDismissible={false} style={styles.profile} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  title: {
    color: '#111827',
    fontSize: 20,
    fontWeight: '700',
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: '#e5e7eb',
  },
  closeText: {
    color: '#374151',
    fontSize: 28,
    lineHeight: 32,
  },
  profile: {
    flex: 1,
  },
});
