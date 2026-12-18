import { locationCache } from '../lib/parkedCarsStorage';
import ParkingLoader from '../components/ParkingLoader';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth, useReverification } from '@clerk/expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProfilePhoto from '../components/ProfilePhoto';

function Action({ label, onPress, disabled, danger, primary, disclosure }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, disclosure && styles.disclosure, primary && styles.primary, (pressed || disabled) && styles.dim]}>
      <Text style={[styles.action, disclosure && styles.rowTitle, danger && styles.danger, primary && styles.white]}>{label}</Text>
      {disclosure && <Text style={styles.chevron}>›</Text>}
    </Pressable>
  );
}

export default function AccountSettings({ inline = false, user, onBack, onClose }) {
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const updatePassword = useReverification(params => user.updatePassword(params));
  const deleteAccount = useReverification(() => user.delete());
  const createEmail = useReverification(email => user.createEmailAddress({ email }));
  const createPhone = useReverification(phoneNumber => user.createPhoneNumber({ phoneNumber }));
  const updateAccount = useReverification(fields => user.update(fields));
  const [draft, setDraft] = useState('');
  const [candidate, setCandidate] = useState(null);
  const [code, setCode] = useState('');
  const [panel, setPanel] = useState(null);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  // Clear verification codes and password drafts when switching account tasks.
  function open(next) {
    setPanel(next);
    setDraft(next === 'username' ? user.username : '');
    setCandidate(null);
    setCode('');
    setCurrent('');
    setPassword('');
    setConfirm('');
    setNotice(null);
  }

  async function run(section, operation) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const message = await operation();
      if (message) {
        if (section === 'photo') setPanel(null);
        setNotice({ section, message });
      }
    } catch (error) {
      setNotice({ section, failed: true, message: error?.errors?.[0]?.longMessage ||
        'Could not complete this request. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  function feedback(section) {
    return notice?.section === section ? (
      <Text accessibilityRole="alert" style={notice.failed ? styles.danger : styles.success}>{notice.message}</Text>
    ) : null;
  }

  const isPhone = panel === 'phone';
  const field = isPhone ? 'phoneNumber' : 'emailAddress';
  const contact = isPhone ? 'phone number' : 'email';
  const normalize = value => isPhone ? value.replace(/[ ()-]/g, '') : value.trim().toLowerCase();

  async function sendCode(resource) {
    setCandidate(resource);
    setCode('');
    if (isPhone) await resource.prepareVerification();
    else await resource.prepareVerification({ strategy: 'email_code' });
    return 'Verification code sent.';
  }

  async function startChange() {
    if (panel === 'username') {
      await updateAccount({ username: draft.trim() });
      open(null);
      return 'Username saved.';
    }
    const value = normalize(draft);
    const primary = isPhone ? user.primaryPhoneNumber : user.primaryEmailAddress;
    if (primary && normalize(primary[field]) === value) {
      setNotice({ section: 'contact', failed: true, message: 'This is already your primary ' + contact + '.' });
      return;
    }
    const existing = (isPhone ? user.phoneNumbers : user.emailAddresses) || [];
    const resource = existing.find(item => normalize(item[field]) === value)
      ?? await (isPhone ? createPhone(value) : createEmail(value));
    if (resource.verification?.status === 'verified') {
      setCandidate(resource);
      return;
    }
    return sendCode(resource);
  }

  async function makePrimary() {
    let verified = candidate;
    if (candidate.verification?.status !== 'verified') {
      verified = await candidate.attemptVerification({ code: code.trim() });
      if (verified.verification?.status !== 'verified') {
        setNotice({ section: 'contact', failed: true, message: 'Verification incomplete. Check the code and try again.' });
        return;
      }
      setCandidate(verified);
    }
    await updateAccount(isPhone ? { primaryPhoneNumberId: verified.id } : { primaryEmailAddressId: verified.id });
    open(null);
    return isPhone ? 'Primary phone number updated.' : 'Primary email updated.';
  }

  async function changePhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1, base64: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset.file && !asset.base64) throw new Error('Missing image data');
    await user.setProfileImage({ file: asset.file ?? `data:image/jpeg;base64,${asset.base64}` });
    return 'Profile photo updated.';
  }

  async function savePassword() {
    if (password !== confirm) {
      setNotice({ section: 'security', failed: true, message: 'The new passwords don’t match.' });
      return;
    }
    await updatePassword({ newPassword: password, ...(user.passwordEnabled && { currentPassword: current }) });
    open(null);
    return 'Password saved.';
  }

  const editingContact = ['email', 'phone', 'username'].includes(panel);
  const editingSecurity = editingContact || panel === 'password';
  const focusSection = inline && (editingSecurity || panel === 'delete');
  if (!user) return <ParkingLoader label="Loading account settings" />;
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={[styles.width, styles.header]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to profile" onPress={onBack} style={styles.back}>
          <Text style={styles.arrow}>‹</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>Account settings</Text>
      </View>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.width, styles.content, { paddingBottom: insets.bottom + (inline ? 8 : 24) }]}>
        {!focusSection && <View style={[styles.group, inline && styles.webGroup]}>
          <View style={styles.summary}>
            <ProfilePhoto user={user} size={64} />
            <View style={styles.identity}>
              <Text numberOfLines={2} style={styles.heading}>{user.fullName || user.username || 'ParkD member'}</Text>
              {user.primaryEmailAddress && <Text numberOfLines={1} style={styles.detail}>{user.primaryEmailAddress.emailAddress}</Text>}
            </View>
            <Action label={panel === 'photo' ? 'Done' : 'Edit photo'} disabled={busy}
              onPress={() => open(panel === 'photo' ? null : 'photo')} />
          </View>
          {panel === 'photo' && (
            <View style={styles.options}>
              <Action label="Change photo" disabled={busy} onPress={() => run('photo', changePhoto)} />
              {user.hasImage && <Action danger label="Remove photo" disabled={busy} onPress={() => run('photo', async () => {
                await user.setProfileImage({ file: null });
                return 'Photo removed.';
              })} />}
            </View>
          )}
          {feedback('photo')}
        </View>}
        {(!inline || panel !== 'delete') && <View style={[styles.group, inline && styles.webGroup]}>
          <Text accessibilityRole="header" style={styles.caption}>Sign-in and security</Text>
          {!focusSection && user.externalAccounts?.map(account => (
            <View key={account.id} style={styles.provider}>
              <Text style={[styles.rowTitle, styles.providerName]}>{account.provider.replace(/^oauth_/, '').replaceAll('_', ' ')}</Text>
              <Text style={styles.detail}>Connected</Text>
            </View>
          ))}
          {editingContact ? (
            <>
              {candidate ? (
                <>
                  <Text style={styles.detail}>
                    {candidate.verification?.status === 'verified'
                      ? `Use ${candidate[field]} as your primary ${contact}?`
                      : `Enter the code for ${candidate[field]}.`}
                  </Text>
                  {candidate.verification?.status !== 'verified' && (
                    <TextInput accessibilityLabel="Verification code" placeholder="Verification code"
                      placeholderTextColor="#64748b" keyboardType="number-pad" autoComplete="one-time-code"
                      editable={!busy} value={code} onChangeText={setCode} style={styles.input} />
                  )}
                  <Action primary label={candidate.verification?.status === 'verified' ? 'Make primary' : 'Verify and make primary'}
                    disabled={busy || (candidate.verification?.status !== 'verified' && !code.trim())}
                    onPress={() => run('contact', makePrimary)} />
                  {candidate.verification?.status !== 'verified' && (
                    <Action label="Resend code" disabled={busy} onPress={() => run('contact', () => sendCode(candidate))} />
                  )}
                </>
              ) : (
                <>
                  <TextInput accessibilityLabel={panel === 'username' ? 'Username' : 'New ' + contact}
                    placeholder={panel === 'username' ? 'Username' : isPhone ? 'Phone with country code' : 'New email address'}
                    placeholderTextColor="#64748b" autoCapitalize="none" autoCorrect={false}
                    keyboardType={isPhone ? 'phone-pad' : panel === 'email' ? 'email-address' : 'default'}
                    editable={!busy} value={draft} onChangeText={setDraft} style={styles.input} />
                  <Action primary label={panel === 'username' ? 'Save username' : 'Send code'}
                    disabled={busy || !draft.trim()} onPress={() => run('contact', startChange)} />
                </>
              )}
              {panel !== 'username' && (isPhone || user.primaryEmailAddress) && (
                <Text style={styles.detail}>Your previous {contact} will stay linked to your account.</Text>
              )}
              <Action label="Cancel" disabled={busy} onPress={() => open(null)} />
            </>
          ) : !focusSection && (
            <>
              <Action disclosure label={user.primaryEmailAddress ? 'Change email' : 'Add email'} disabled={busy} onPress={() => open('email')} />
              {user.primaryPhoneNumber && <Action disclosure label="Change phone number" disabled={busy} onPress={() => open('phone')} />}
              {user.username && <Action disclosure label="Change username" disabled={busy} onPress={() => open('username')} />}
            </>
          )}
          {feedback('contact')}
          {panel === 'password' ? (
            <>
              {[
                ...(user.passwordEnabled ? [['Current password', current, setCurrent, 'current-password']] : []),
                ['New password', password, setPassword, 'new-password'],
                ['Confirm new password', confirm, setConfirm, 'new-password'],
              ].map(([label, value, change, autoComplete]) => (
                <TextInput key={label} accessibilityLabel={label} placeholder={label} placeholderTextColor="#64748b"
                  secureTextEntry autoComplete={autoComplete} autoCapitalize="none" autoCorrect={false}
                  editable={!busy} value={value} onChangeText={change} style={styles.input} />
              ))}
              <Action primary label="Save password" disabled={busy || !password || !confirm || (user.passwordEnabled && !current)}
                onPress={() => run('security', savePassword)} />
              <Action label="Cancel" disabled={busy} onPress={() => open(null)} />
            </>
          ) : !focusSection && (
            <Action disclosure label={user.passwordEnabled ? 'Change password' : 'Set password'} disabled={busy}
              onPress={() => open('password')} />
          )}
          {feedback('security')}
        </View>}
        {!focusSection && <View style={[styles.group, inline && styles.webGroup]}>
          <Action disclosure label="Sign out" disabled={busy} onPress={() => run('session', async () => {
            await signOut();
            await locationCache.activate(null);
            onClose();
          })} />
          {feedback('session')}
        </View>}
        {panel === 'delete' ? (
          <View style={styles.confirmation}>
            <Text style={styles.heading}>Delete your account?</Text>
            <Text style={styles.detail}>You’ll permanently lose access to this account. This can’t be undone.</Text>
            <Action label="Cancel" disabled={busy} onPress={() => open(null)} />
            <Action danger label="Permanently delete account" disabled={busy}
              onPress={() => run('delete', async () => {
                await deleteAccount();
                await locationCache.activate(null);
                onClose();
              })} />
            {feedback('delete')}
          </View>
        ) : !focusSection && (
          <View>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: panel === 'more' }}
              disabled={busy} onPress={() => open(panel === 'more' ? null : 'more')} style={styles.more}>
              <Text style={styles.detail}>More options</Text>
              <Text style={styles.detail}>{panel === 'more' ? '−' : '+'}</Text>
            </Pressable>
            {panel === 'more' && (
              <Action danger label="Delete account" disabled={busy} onPress={() => open('delete')} />
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  width: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64 },
  back: { width: 44, height: 44, marginLeft: -12, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  arrow: { fontSize: 32, lineHeight: 36, color: '#334155' },
  title: { flex: 1, fontSize: 20, fontWeight: '700', color: '#101c33' },
  content: { paddingTop: 4 },
  webGroup: { paddingVertical: 8, gap: 4 },
  group: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#dce3ed', paddingVertical: 16, gap: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around', backgroundColor: '#f5f7fb', borderRadius: 14 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identity: { flex: 1, gap: 3 },
  caption: { color: '#53647b', fontWeight: '600', fontSize: 14, marginVertical: 4 },
  provider: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, gap: 8 },
  button: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
  disclosure: { flexDirection: 'row', justifyContent: 'space-between', minHeight: 48 },
  rowTitle: { flexShrink: 1, fontWeight: '500', color: '#14233b', fontSize: 16 },
  providerName: { textTransform: 'capitalize' },
  chevron: { color: '#64748b', fontSize: 24 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52 },
  confirmation: { padding: 16, borderRadius: 16, backgroundColor: '#fff5f5', marginTop: 18, gap: 8 },
  action: { fontWeight: '600', fontSize: 16, color: '#1d4ed8' },
  heading: { color: '#101c33', fontWeight: '700', fontSize: 17 },
  detail: { color: '#475569', fontSize: 14, lineHeight: 20 },
  input: { minHeight: 48, borderRadius: 12, backgroundColor: '#f1f5f9', paddingHorizontal: 12, color: '#101c33', fontSize: 16 },
  primary: { backgroundColor: '#1d4ed8' },
  white: { color: '#fff' },
  dim: { opacity: 0.5 },
  danger: { color: '#b91c1c' },
  success: { color: '#047857' },
});
