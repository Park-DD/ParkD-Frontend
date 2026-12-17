import { describeRule } from '../lib/parkingRules.mjs';
import ParkingLoader from '../components/ParkingLoader';
import { useAuth } from '@clerk/expo';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { adminImportRequest, discardImport, uploadSignCsv } from '../lib/parkingApi';

const metadata = {
  country: 'Country code (US)', region: 'State or region', city: 'City', dataset: 'Dataset ID',
  timezone: 'Time zone (America/New_York)', crs: 'Coordinate system (EPSG:4326 or PROJ definition)',
  bounds: 'Bounds in degrees (west, south, east, north)', decimal: 'Decimal separator (. or ,)',
};
const labels = { x: 'X / longitude', y: 'Y / latitude' };

function Button({ title, onPress, subtle, disabled }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.button, subtle && s.secondary, (pressed || disabled) && s.dim]}>
      <Text style={[s.buttonText, subtle && s.link]}>{title}</Text>
    </Pressable>
  );
}

export default function AdminImports({ onBack, PreviewMap, backLabel = 'Profile' }) {
  const { getToken } = useAuth();
  const insets = useSafeAreaInsets();
  const scroll = useRef(null);
  // The upload ID is available before the React state update. Use it to stop polling
  // when the administrator leaves or starts another upload.
  const active = useRef(null);
  const [job, setJob] = useState(null);
  const [mapping, setMapping] = useState(null);
  const [field, setField] = useState(null);
  const [accepted, setAccepted] = useState([]);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const tokenProvider = useRef(getToken);

  useEffect(() => () => {
    if (active.current) discardImport(tokenProvider.current, active.current).catch(() => {});
    active.current = null;
  }, []);

  function top() { scroll.current?.scrollTo({ y: 0, animated: false }); }

  async function run(label, task) {
    if (busy) return;
    setBusy(label);
    setError('');
    try { await task(); }
    catch (reason) { setError(reason.message || 'Please try again.'); }
    finally { setBusy(''); top(); }
  }

  async function choose() {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, base64: false });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!/\.csv$/i.test(asset.name) || asset.size > 512 * 1024 ** 2)
      throw new Error('Choose a .csv file up to 512 MiB.');
    const web = Platform.OS === 'web';
    const file = web ? asset.file : new File(asset.uri);
    let data;
    try { data = await uploadSignCsv(getToken, file); }
    finally { if (web) URL.revokeObjectURL(asset.uri); }
    active.current = data.id;
    setJob({ ...data, name: asset.name });
    setMapping({ ...data.profile, bounds: data.profile.bounds.join(', ') });
    setField(null);
    setSaved(data.saved);
    const { x, y, description, sign_code } = data.profile.columns;
    if ((data.recognized || data.inferred) && x && y && (description || sign_code)) {
      setBusy('Checking parking signs in ' + data.profile.city + '…');
      await submit('/preview', data.id, data.profile);
    }
  }

  // Preview and publication return 202. Poll the job instead of resubmitting a write
  // when a status request fails.
  async function status(id = job.id) {
    while (active.current === id) {
      const result = await adminImportRequest(getToken, id);
      if (['staging', 'publishing'].includes(result.state)) {
        await new Promise(resolve => setTimeout(resolve, 3000));
        continue;
      }
      setPending(false);
      if (result.error) { setPreview(null); throw new Error(result.error); }
      setPreview(result);
      return;
    }
  }

  // The first preview can run in the same event as the upload. In that case the server's
  // profile already has numeric bounds and the editable form has not rendered yet.
  async function submit(action, id = job.id, detected) {
    let body;
    if (action === '/preview') setAccepted([]);
    if (action === '/approve') body = { accepted };
    if (detected) body = { profile: detected };
    else if (action === '/preview') {
      const bounds = mapping.bounds.split(',').map(v => v.trim() ? Number(v) : NaN);
      body = { profile: { ...mapping, bounds } };
    }
    setConfirm(false);
    await adminImportRequest(getToken, id, action, body);
    setPending(true);
    await status(id);
  }

  function reset() {
    if (!pending) discardImport(getToken, job.id).catch(() => {});
    active.current = null;
    setJob(null);
    setPreview(null);
    setConfirm(false);
    setPending(false);
    setError('');
    top();
  }

  function assign(header) {
    const columns = { ...mapping.columns };
    if (header) columns[field] = header;
    else delete columns[field];
    setMapping({ ...mapping, columns });
    setField(null);
    setSaved(false);
  }

  const published = preview?.state === 'published';
  return (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <View style={[s.width, s.header]}>
        <Pressable accessibilityRole="button" onPress={onBack} hitSlop={10}><Text style={s.link}>‹ {backLabel}</Text></Pressable>
        <Text style={s.tag}>PARKD ADMIN</Text>
      </View>
      <ScrollView ref={scroll} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.width, s.content, { paddingBottom: insets.bottom + 32 }]}>
        <Text accessibilityRole="header" style={s.title}>Parking sign imports</Text>
        <Text style={s.muted}>{job?.name || 'Review a city’s original CSV before making changes.'}</Text>
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        {busy ? <ParkingLoader label={busy} />
          : !job ? (
            <View style={s.card}>
              <Text style={s.tag}>01   /   SOURCE FILE</Text>
              <Text style={s.heading}>Choose a parking sign dataset</Text>
              <Text style={s.muted}>UTF-8 CSV · Up to 512 MiB. ParkD detects the headers and suggests a mapping.</Text>
              <Button title="Choose CSV" onPress={() => run('Analyzing CSV…', choose)} />
              <Text style={s.muted}>Upload one US city at a time. Review the suggested city and accepted signs before publishing.</Text>
            </View>
          ) : pending ? <Button title="Check import status" onPress={() => run('Checking…', status)} />
          : !preview ? (
            <>
              <View style={s.card}>
                <Text style={s.tag}>02   /   {job.recognized ? 'RECOGNIZED SOURCE' : job.saved ? 'SAVED MAPPING' : job.inferred ? 'SUGGESTED CITY' : 'NEW SOURCE'}</Text>
                <Text style={s.heading}>{mapping.city || 'Source details'}</Text>
                {!job.recognized && !job.inferred && !job.saved && <Text style={s.muted}>We couldn’t identify one city confidently. Check the source details and coordinate columns below.</Text>}
                {Object.entries(metadata).map(([key, label]) => (
                  <View key={key}>
                    <Text style={s.muted}>{label}</Text>
                    <TextInput accessibilityLabel={label} autoCorrect={false} autoCapitalize="none"
                      style={s.input} value={mapping[key]} onChangeText={value => {
                        setMapping({ ...mapping, [key]: key === 'country' ? value.toUpperCase() : value });
                        setSaved(false);
                      }} />
                  </View>
                ))}
                {Object.entries(mapping.filters).map(([key, values]) =>
                  <Text key={key} style={s.muted}>Keep {key} in {JSON.stringify(values)}</Text>)}
              </View>
              <View style={s.card}>
                <Text style={s.heading}>Column mapping</Text>
                <Text style={s.muted}>Choose distinct headers for both coordinates and at least one sign code or description. Use a stable dataset ID for repeat uploads.</Text>
                {mapping.country === 'US' && mapping.dataset !== 'nfid-uabd' && <>
                  <Text style={s.muted}>{mapping.parkingSignsOnly === false
                    ? 'All sign types will be included. Use this only for a parking-only file.'
                    : 'ParkD skips unrelated signs using parking keywords and sign codes.'}</Text>
                  <Button subtle title={mapping.parkingSignsOnly === false ? 'Filter for parking signs' : 'Include all sign types'}
                    onPress={() => { setMapping({ ...mapping, parkingSignsOnly: mapping.parkingSignsOnly === false }); setSaved(false); }} />
                </>}
                {job.fields.map(key => (
                  <View key={key}>
                    <Pressable accessibilityRole="button" style={s.row} onPress={() => setField(field === key ? null : key)}>
                      <Text style={s.label}>{labels[key] || key.replaceAll('_', ' ')}</Text>
                      <Text style={[s.link, s.right]}>{mapping.columns[key] || 'Skip'}  {field === key ? '−' : '+'}</Text>
                    </Pressable>
                    {field === key && <View style={s.options}>
                      {['', ...mapping.headers].map(header => (
                        <Pressable key={header} accessibilityRole="button" onPress={() => assign(header)} style={s.row}>
                          <Text style={s.link}>{header || 'Skip column'}</Text>
                        </Pressable>
                      ))}
                    </View>}
                  </View>
                ))}
              </View>
              <Button title="Preview standardized signs" onPress={() => run('Validating signs…', () => submit('/preview'))} />
            </>
          ) : (
            <>
              <View style={s.card}>
                <Text style={s.tag}>{published ? 'IMPORT COMPLETE' : preview.live ? '03   /   REVIEW' : 'PREVIEW ONLY'}</Text>
                <Text style={s.heading}>{mapping.city}, {mapping.region}</Text>
                <Text style={s.muted}>{mapping.dataset} · {mapping.timezone} · {mapping.crs.startsWith('+') ? 'Custom projection' : mapping.crs}</Text>
                {!published && <Text style={s.muted}>{job.inferred && !job.saved ? 'Estimated from sample coordinates. Verify the city and locations.' : 'Check the locations and sample signs.'} Use Edit mapping to correct the source.</Text>}
                <Text style={s.label}>Coordinates · {mapping.columns.x} / {mapping.columns.y}</Text>
                <Text style={s.label}>Signs · {[mapping.columns.sign_code, mapping.columns.description].filter(Boolean).join(' / ')}</Text>
                <Text style={s.title}>{preview.report.staged.toLocaleString()} {published ? 'imported' : 'accepted'}</Text>
                <Text style={s.muted}>{preview.report.rows.toLocaleString()} rows read · {preview.report.codes} distinct codes</Text>
                {mapping.parkingSignsOnly === false && <Text style={s.error}>All sign types included. Confirm this file contains only parking signs.</Text>}
                {Object.entries(preview.report.excluded).map(([key, count]) =>
                  <Text key={key} style={s.label}>{key.replaceAll('_', ' ')} · {count}</Text>)}
              </View>
              {!published && preview.report.unresolved > 0 && <View style={s.card}>
                <Text style={s.heading}>{preview.report.unresolved} unresolved before review</Text>
                <Text style={s.muted}>Showing up to ten panels. Only selected proposals become rules on publication. Other signs remain unverified.</Text>
                {preview.review?.map(row => (
                  <View key={row.fingerprint}>
                    <Text style={s.label}>Row {row.source_row} · {row.sign_code} {row.description}</Text>
                    <Text style={s.muted}>{row.error || describeRule(row.proposal)}</Text>
                    {row.proposal && <Button subtle title={accepted.includes(row.token) ? 'Undo approval' : 'Approve proposal'}
                      onPress={() => {
                        setConfirm(false);
                        setAccepted(list => list.includes(row.token) ? list.filter(t => t !== row.token) : [...list, row.token]);
                      }} />}
                  </View>
                ))}
              </View>}
              {PreviewMap && preview.rows.length > 0 && <View style={s.card}>
                <Text style={s.heading}>Sample sign locations</Text>
                <PreviewMap samples={preview.rows} />
              </View>}
              {preview.rows.map(row => (
                <View key={row.source_row} style={s.card}>
                  <Text style={s.tag}>ROW {row.source_row}   /   {row.sign_code || 'NO CODE'}</Text>
                  <Text style={s.heading}>{row.description || 'No description'}</Text>
                  <Text style={s.muted}>{describeRule(row.rule)}</Text>
                  <Text style={s.muted}>{[row.street, row.side, row.category !== 'UNKNOWN' && row.category].filter(Boolean).join(' · ')}</Text>
                  <Text selectable style={s.label}>{row.latitude}, {row.longitude}</Text>
                </View>
              ))}
              {!published && <>
                {preview.live && preview.report.staged > 0 ? confirm ? (
                  <View style={s.card}>
                    <Text style={s.heading}>Publish {mapping.city} signs to the live map?</Text>
                    <Text style={s.muted}>{accepted.length} proposals selected. This inserts or updates all {preview.report.staged} accepted signs. Excluded rows are skipped. Existing signs missing from this file stay on the map.</Text>
                    <Button title="Confirm publication" onPress={() => run('Importing signs…', () => submit('/approve'))} />
                    <Button subtle title="Cancel" onPress={() => setConfirm(false)} />
                  </View>
                ) : <Button title="Publish to live map" onPress={() => setConfirm(true)} />
                  : <Text style={s.muted}>No changes made. Check excluded rows, US source details and column mapping. NYC’s original format requires its default mapping.</Text>}
                {!job.recognized && preview.report.staged > 0 &&
                  <Button disabled={saved} title={saved ? 'Mapping saved' : 'Save mapping for these headers'}
                    onPress={() => run('Saving mapping…', async () => {
                      await adminImportRequest(getToken, job.id, '/save');
                      setSaved(true);
                    })} />}
                <Button subtle title="Edit mapping" onPress={() => { setPreview(null); setConfirm(false); top(); }} />
              </>}
            </>
          )}
        {job && !busy && <Button subtle title="Start another upload" onPress={reset} />}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f5f7fb' },
  width: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 58 },
  content: { gap: 14 },
  title: { fontSize: 26, fontWeight: '800', color: '#101c33' },
  heading: { fontSize: 18, fontWeight: '700', color: '#14233b' },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 18, gap: 12 },
  tag: { fontSize: 12, fontWeight: '800', color: '#12695b', letterSpacing: 1 },
  link: { color: '#2457b8', fontSize: 16, fontWeight: '600' },
  muted: { color: '#53647c', lineHeight: 21 },
  label: { color: '#14233b', fontSize: 15 },
  input: { color: '#14233b', padding: 12, backgroundColor: '#f5f7fb', borderRadius: 10, fontSize: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 48, borderTopWidth: 1, borderColor: '#edf0f7' },
  right: { flexShrink: 1, textAlign: 'right' },
  options: { backgroundColor: '#f5f7fb', paddingHorizontal: 12 },
  button: { minHeight: 50, backgroundColor: '#2457b8', justifyContent: 'center', alignItems: 'center', borderRadius: 14, padding: 10 },
  buttonText: { fontSize: 16, color: '#fff', fontWeight: '700' },
  secondary: { backgroundColor: '#e9effb' },
  dim: { opacity: 0.55 },
  error: { color: '#b91c1c' },
});
