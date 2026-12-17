import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { operationsRequest } from '../lib/parkingApi';

const reasons = ['Incorrect rule', 'Removed sign', 'Wrong location', 'Conflicting rules', 'Outdated sign'];

export default function ReportSign({ sign, point, getToken }) {
  const [open, setOpen] = useState(false);
  const [category, choose] = useState(sign ? reasons[0] : 'Missing sign');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const target = sign ? { signId: sign.id } : { latitude: point.latitude, longitude: point.longitude };

  async function submit() {
    setBusy(true);
    try {
      await operationsRequest(getToken, 'reports', 'POST', { ...target, category, note: note.trim() });
      setStatus('sent');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (status === 'sent') return <Text accessibilityRole="alert" style={s.text}>Report submitted for review. Thank you.</Text>;
  return (
    <View style={s.box}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}>
        <Text style={s.action}>{open ? 'Cancel report' : sign ? 'Report a sign issue' : 'Report a missing sign here'}</Text>
      </Pressable>
      {open && <>
        {sign && <View style={s.options}>{reasons.map(item => (
          <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: category === item }}
            onPress={() => choose(item)} style={[s.option, item === category && s.active]}>
            <Text style={s.text}>{item}</Text>
          </Pressable>
        ))}</View>}
        <Text style={s.text}>{sign ? 'Shares the selected public sign' : 'Shares this pin (' + point.latitude.toFixed(5) + ', ' + point.longitude.toFixed(5) + ')'} and your description with reviewers. Leave out personal details.</Text>
        <TextInput multiline maxLength={500} accessibilityLabel="Describe the sign issue" placeholder="What did you see on the street?"
          style={s.input} value={note} onChangeText={setNote} />
        {!!status && <Text accessibilityRole="alert" style={s.text}>{status}</Text>}
        <Pressable accessibilityRole="button" disabled={busy || !note.trim()} onPress={submit}>
          <Text style={[s.action, !note.trim() && { opacity: 0.45 }]}>{busy ? 'Sending…' : 'Submit report'}</Text>
        </Pressable>
      </>}
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: 8, paddingVertical: 4 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  option: { padding: 9, borderRadius: 10, backgroundColor: '#f1f5f9' },
  active: { backgroundColor: '#bfdbfe' },
  text: { color: '#334155', fontSize: 13, lineHeight: 19 },
  input: { minHeight: 66, borderWidth: 1, borderColor: '#cbd5e1', padding: 10, borderRadius: 10, color: '#172033' },
  action: { fontWeight: '600', color: '#1d4ed8', paddingVertical: 8 },
});
