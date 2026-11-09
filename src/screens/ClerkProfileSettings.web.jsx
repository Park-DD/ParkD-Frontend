import { UserProfile } from '@clerk/expo/web';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function ClerkProfileSettings({ onBack }) {
  return (
    <View style={styles.screen}>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.backButton}>
        <Text style={styles.backText}>‹ Back</Text>
      </Pressable>
      <UserProfile routing="hash" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f8fafc',
  },
  backButton: {
    width: '100%',
    maxWidth: 480,
    paddingVertical: 8,
  },
  backText: {
    color: '#2563eb',
    fontSize: 16,
    fontWeight: '600',
  },
});
