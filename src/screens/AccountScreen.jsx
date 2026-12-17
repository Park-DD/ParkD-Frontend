import TestAd from '../components/TestAd';
import ParkingLoader from '../components/ParkingLoader';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProfilePhoto from '../components/ProfilePhoto';
import AdminImports from './AdminImports';
import AccountSettings from './AccountSettings';

function EditName({ user, onDone }) {
  const [firstName, setFirstName] = useState(user.firstName || '');
  const [lastName, setLastName] = useState(user.lastName || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await user.update({ firstName: firstName.trim(), lastName: lastName.trim() });
      onDone();
    } catch (reason) {
      setError(reason.errors?.[0]?.longMessage || 'Could not update your name. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.editor}>
      <TextInput accessibilityLabel="First name" placeholder="First name" value={firstName}
        autoCapitalize="words" editable={!saving} onChangeText={setFirstName} style={styles.input} />
      <TextInput accessibilityLabel="Last name" placeholder="Last name" value={lastName}
        autoCapitalize="words" editable={!saving} onChangeText={setLastName} style={styles.input} />
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <View style={styles.buttons}>
        <Pressable accessibilityRole="button" disabled={saving} onPress={onDone} style={styles.edit}>
          <Text style={styles.editText}>Cancel</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={saving} onPress={save} style={styles.edit}>
          <Text style={styles.editText}>{saving ? 'Saving…' : 'Save name'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function AccountScreen({ inline = false, essentialTask = true, page, setPage, user }) {
  const insets = useSafeAreaInsets();
  const close = () => setPage(null);
  const back = () => setPage('profile');
  const admin = user?.publicMetadata?.role === 'admin';
  const email = user?.primaryEmailAddress;
  const details = [
    ['Email', email?.emailAddress],
    ['Phone', user?.primaryPhoneNumber?.phoneNumber],
    ['Username', user?.username],
    ['Member since', user?.createdAt?.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })],
  ].filter(([, value]) => value);

  const content = (
    <>
      {page && !user ? (
        <ParkingLoader label="Loading profile" />
      ) : admin && page === 'admin' ? (
        <AdminImports key={user.id} onBack={back} />
      ) : page === 'settings' ? (
        <AccountSettings inline={inline} user={user} onBack={back} onClose={close} />
      ) : (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <View style={[styles.width, styles.header]}>
            <Text accessibilityRole="header" style={styles.title}>My profile</Text>
            <Pressable accessibilityLabel="Close profile" accessibilityRole="button" onPress={close} style={styles.close}>
              <Text style={styles.cross}>×</Text>
            </Pressable>
          </View>
          <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.width, { paddingBottom: insets.bottom + (inline ? 14 : 28) }]}>
            <View style={[styles.identity, inline && styles.webIdentity]}>
              <View style={styles.ring}><ProfilePhoto user={user} size={inline ? 128 : 104} /></View>
              <View style={inline ? styles.webSummary : styles.summary}>
                {page === 'name' ? <EditName user={user} onDone={back} /> : (
                  <>
                    <Text style={styles.name}>{user?.fullName || user?.username || email?.emailAddress || 'ParkD member'}</Text>
                    <Pressable accessibilityRole="button" disabled={!user} onPress={() => setPage('name')}
                      style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
                      <Text style={styles.editText}>Edit name</Text>
                    </Pressable>
                  </>
                )}
              </View>
            </View>
            {details.length > 0 && (
              <>
                <Text accessibilityRole="header" style={[styles.section, inline && { marginTop: 12 }]}>Account details</Text>
                <View style={styles.card}>
                  {details.map(([label, value], index) => (
                    <View key={label} style={[styles.field, inline && styles.webField, index > 0 && styles.divider]}>
                      <Text style={styles.label}>{label}</Text>
                      <Text selectable style={[styles.value, inline && styles.webValue]}>{value}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}
            <Pressable accessibilityRole="button" disabled={!user} onPress={() => setPage('settings')}
              style={({ pressed }) => [styles.card, styles.row, inline ? styles.webRow : { marginTop: 20 }, pressed && styles.pressed]}>
              <View style={styles.rowBody}>
                <Text style={styles.value}>Account settings</Text>
                <Text style={styles.label}>Photo, email, security and sign out</Text>
              </View>
              <Text style={styles.cross}>›</Text>
            </Pressable>
            {admin && (
              <Pressable accessibilityRole="button" onPress={() => setPage('admin')}
                style={({ pressed }) => [styles.card, styles.row, inline ? styles.webRow : { marginTop: 14 }, pressed && styles.pressed]}>
                <View style={styles.rowBody}>
                  <Text style={styles.value}>Admin dashboard</Text>
                  <Text style={styles.label}>{inline ? 'Reports, signs, imports and users' : 'Import parking signs from a CSV'}</Text>
                </View>
                <Text style={styles.cross}>›</Text>
              </Pressable>
            )}
            {page === 'profile' && user && !admin && <TestAd key={user.id} essentialTask={essentialTask} />}
          </ScrollView>
        </View>
      )}
    </>
  );

  if (inline) return content;
  return (
    <Modal animationType="slide" presentationStyle="fullScreen" visible={Boolean(page)}
      onRequestClose={page === 'profile' ? close : back}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  editor: { width: '100%', gap: 10 },
  input: { minHeight: 48, paddingHorizontal: 14, backgroundColor: '#fff', borderRadius: 12, color: '#14233b', fontSize: 16 },
  buttons: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 10 },
  error: { color: '#b91c1c' },
  screen: { flex: 1, backgroundColor: '#f5f7fb' },
  width: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 62 },
  title: { fontSize: 21, fontWeight: '700', color: '#101c33' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  cross: { fontSize: 26, color: '#475569' },
  summary: { width: '100%', alignItems: 'center', gap: 12 },
  webIdentity: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', paddingTop: 0 },
  webSummary: { flexGrow: 1, flexBasis: 145, minWidth: 0, gap: 8, alignItems: 'center' },
  webField: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 10 },
  webValue: { flexShrink: 1, textAlign: 'right', fontSize: 14 },
  webRow: { marginTop: 10, paddingVertical: 10 },
  identity: { alignItems: 'center', paddingTop: 10, gap: 12 },
  ring: { padding: 4, backgroundColor: '#fff', borderRadius: 60, elevation: 2, shadowColor: '#183662', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  name: { fontSize: 26, fontWeight: '700', color: '#101c33', textAlign: 'center' },
  edit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 22, backgroundColor: '#e1ebff', borderRadius: 22 },
  editText: { color: '#1d4ed8', fontWeight: '700', fontSize: 15 },
  section: { fontSize: 17, fontWeight: '700', color: '#101c33', marginTop: 24, marginBottom: 10 },
  card: { backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 18 },
  field: { paddingVertical: 14, gap: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#dce3ed' },
  label: { color: '#53647b', fontSize: 14 },
  value: { color: '#14233b', fontSize: 16, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 },
  rowBody: { flex: 1, gap: 4 },
  pressed: { opacity: 0.65 },
});
