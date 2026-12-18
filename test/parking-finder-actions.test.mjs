import assert from 'node:assert/strict';
import * as mapControls from '../src/lib/mapControls.web.js';
import { createRequire } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { transformFileSync } = require('@babel/core');
const { createElement, Fragment } = require('react');
const native = Object.fromEntries(['FlatList', 'Pressable', 'ScrollView', 'Switch', 'Text', 'TextInput', 'View'].map(name => [name, name]));
native.StyleSheet = { create: styles => styles };

function component(name, imports, directory = 'components') {
  const { code } = transformFileSync(fileURLToPath(new URL(`../src/${directory}/${name}.jsx`, import.meta.url)), {
    configFile: false,
    babelrc: false,
    plugins: [['@babel/plugin-transform-react-jsx', { pragma: 'createElement', pragmaFrag: 'Fragment' }], '@babel/plugin-transform-modules-commonjs'],
  });
  const exports = {};
  new Function('exports', 'require', 'createElement', 'Fragment', code)(exports, key => imports[key], createElement, Fragment);
  return exports.default;
}

function flatten(node) {
  if (Array.isArray(node)) return node.flatMap(flatten);
  return node?.props ? [node, ...flatten(node.props.children)] : [];
}

function press(tree, label) {
  const button = flatten(tree).find(node =>
    node.type === 'Pressable' && node.props.children?.props?.children === label);
  assert.ok(button, `Expected ${label}`);
  assert.equal(Boolean(button.props.disabled), false);
  button.props.onPress();
}

test('confirms movement per car and edits the selected spot note', async () => {
  let cursor = 0;
  const state = [];
  const actions = [];
  const Finder = component('FindParkedCar', {
    react: { useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], value => { state[index] = value; }];
    } },
    'react-native': native,
    'expo-linking': { openURL: async () => {} },
    '../lib/parkingApi': { parkingNoteLimit: 240 },
    './ParkingReminderOptions': () => null,
  });
  const car = {
    id: 'civic', name: 'Civic',
    parking: { id: 'spot-a', note: 'Level 2', parkedAt: '2026-12-14T00:00:00Z', location: { latitude: 40, longitude: -74 } },
  };
  const render = (isCached = false) => {
    cursor = 0;
    return Finder({
      cars: [car], carId: car.id, isCached,
      onDetailsSave: async (selected, changes) => { actions.push([selected.parking.id, changes]); },
      onCarMoved: async selected => { actions.push([selected.id, selected.parking.id]); },
    });
  };
  assert.ok(!flatten(render()).some(node => node.props.children === 'I moved my car'));
  const fleet = Array.from({ length: 100 }, (_, index) => ({
    ...car, id: String(index), name: `Vehicle ${index}`,
  }));
  let selectedId;
  const picker = () => {
    cursor = 0;
    return flatten(Finder({ cars: fleet, onCarSelect: id => { selectedId = id; } }));
  };
  assert.equal(picker().find(node => node.type === 'FlatList').props.data.length, 100);
  picker().find(node => node.type === 'TextInput').props.onChangeText('vehicle 97');
  const list = picker().find(node => node.type === 'FlatList').props;
  assert.deepEqual(list.data, [fleet[97]]);
  list.renderItem({ item: list.data[0] }).props.onPress();
  assert.equal(selectedId, '97');
  flatten(render()).find(node => node.props.accessibilityState?.expanded === false).props.onPress();
  press(render(), 'I moved my car');
  assert.deepEqual(actions, []);
  press(render(), 'Cancel');
  press(render(), 'Edit parking note');
  const input = flatten(render()).find(node => node.type === 'TextInput');
  assert.equal(input.props.value, 'Level 2');
  input.props.onChangeText('Level 3');
  press(render(), 'Save note');
  await Promise.resolve();
  press(render(), 'I moved my car');
  press(render(), 'Clear saved spot for Civic');
  assert.deepEqual(actions, [['spot-a', { note: 'Level 3' }], ['civic', 'spot-a']]);
  const cached = flatten(render(true));
  assert.ok(cached.some(node => node.type === 'Text' && node.props.children === 'Level 2'));
  assert.ok(!cached.some(node => node.props.children === 'I moved my car' || node.props.children === 'Edit parking note'));
});

test('shows the exact New York deadline and offers email only for supported signs', () => {
  const Reminder = component('ParkingReminderOptions', { 'react-native': native });
  const unsupported = flatten(Reminder({ reminder: { status: 'unavailable' }, enabled: false }));
  assert.ok(unsupported.some(node => node.props.children === 'Reminder unavailable for this sign.'));
  assert.ok(!unsupported.some(node => node.type === 'Switch'));
  const upcoming = flatten(Reminder({
    reminder: { status: 'upcoming', date: '2026-12-14', time: '8:30 AM', emailAvailable: true },
    enabled: false,
  }));
  assert.equal(upcoming.find(node => node.type === 'Switch').props.value, false);
  assert.ok(upcoming.some(node => Array.isArray(node.props.children)
    && node.props.children.join('').includes('Monday, Dec 14 at 8:30 AM New York time')));
});

test('notifies the parking picker only after a new car is saved', async () => {
  let cursor = 0;
  const state = [{ cars: [{ id: 'other', name: 'My Honda', make: 'Honda', model: 'Civic' }] }];
  const newCar = { id: 'scarlett', name: 'Scarlett', make: 'Honda', model: 'Civic', color: 'Red' };
  let finishSaving;
  let saveNotifications = 0;
  const Profile = component('ProfileScreen', {
    '../components/ParkingLoader': 'ParkingLoader',
    '../components/CarColorPicker': { __esModule: true, default: () => null, CarColorPicker: 'CarColorPicker' },
    react: {
      useEffect() {},
      useRef: current => ({ current }),
      useState(initial) {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], value => {
          state[index] = typeof value === 'function' ? value(state[index]) : value;
        }];
      },
    },
    'react-native': {
      ...native,
      KeyboardAvoidingView: 'KeyboardAvoidingView',
      Modal: 'Modal',
      Platform: { OS: 'ios' },
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    '../lib/parkingApi': {
      createCar: (_getToken, fields) => {
        assert.equal(fields.name, newCar.name);
        assert.equal(fields.make, newCar.make);
        assert.equal(fields.model, newCar.model);
        assert.equal(fields.color, 'Red');
        return new Promise(resolve => { finishSaving = resolve; });
      },
    },
  }, 'screens');
  const render = () => {
    cursor = 0;
    return Profile({ onCarSaved: () => { saveNotifications += 1; } });
  };

  const initialCars = state[0];
  state[0] = null;
  const loader = flatten(render()).find(node => node.type === 'ParkingLoader');
  assert.equal(loader.props.label, 'Loading cars');
  assert.ok(!loader.props.compact);
  state[0] = initialCars;
  const list = flatten(render()).find(node => node.type === 'ScrollView');
  assert.ok(list);
  assert.ok(!flatten(list).some(node => node.props.children === '\uFF0B Add car'),
    'Add car must stay reachable outside the scrolling vehicle list');
  press(render(), '\uFF0B Add car');
  const emptyForm = flatten(render());
  assert.deepEqual(emptyForm.filter(node => node.type === 'TextInput').map(node => node.props.accessibilityLabel), [
    'Car nickname, required', 'Car make', 'Car model',
  ]);
  const addButton = emptyForm.find(node => node.type === 'Pressable' && node.props.children?.props?.children === 'Add car');
  assert.equal(addButton.props.disabled, true);
  for (const field of ['make', 'model']) {
    const input = flatten(render()).find(node => node.props.accessibilityLabel === `Car ${field}`);
    input.props.onChangeText(newCar[field]);
  }
  const nickname = emptyForm.find(node => node.props.accessibilityLabel === 'Car nickname, required');
  for (const invalid of ['   ', ' my   HONDA ']) {
    nickname.props.onChangeText(invalid);
    assert.equal(flatten(render()).find(node => node.props.children?.props?.children === 'Add car').props.disabled, true);
  }
  nickname.props.onChangeText(newCar.name);
  emptyForm.find(node => node.type === 'CarColorPicker').props.onChange('Red');
  press(render(), 'Add car');
  assert.equal(saveNotifications, 0);

  finishSaving(newCar);
  await Promise.resolve();
  assert.equal(saveNotifications, 1);
  assert.ok(flatten(render()).some(node => node.props.children === newCar.name));
});

test('ParkD account displays Clerk data and opens its own name editor', async () => {
  const updates = [];
  const user = {
    fullName: 'Alex Park', firstName: 'Alex', lastName: 'Park',
    primaryEmailAddress: { emailAddress: 'alex@example.com' },
    update: async data => updates.push(data),
  };
  let page = 'profile';
  let cursor = 0;
  const state = [];
  const Account = component('AccountScreen', {
    react: { useState(initial) {
      const i = cursor++;
      if (!(i in state)) state[i] = initial;
      return [state[i], value => { state[i] = value; }];
    } },
    'react-native': { ...native, Modal: 'Modal' },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    '../components/ProfilePhoto': () => null,
    './AccountSettings': () => null,
  }, 'screens');
  const render = () => Account({ user, page, setPage: value => { page = value; } });
  assert.equal(render().type, 'Modal');
  const sidebar = Account({ user, page, inline: true, setPage: () => {} });
  assert.ok(!flatten(sidebar).some(node => node.type === 'Modal'));
  assert.ok(flatten(sidebar).some(node => node.props.children === 'alex@example.com'));
  assert.ok(!flatten(render()).some(node => node.props.children === 'My cars'));
  press(render(), 'Edit name');
  const editor = flatten(render()).find(node => node.type?.name === 'EditName');
  const form = () => {
    cursor = 0;
    return editor.type(editor.props);
  };
  flatten(form()).find(node => node.props.accessibilityLabel === 'First name').props.onChangeText(' Sam ');
  press(form(), 'Save name');
  await Promise.resolve();
  assert.deepEqual(updates, [{ firstName: 'Sam', lastName: 'Park' }]);
  assert.equal(page, 'profile');
});

test('ParkD settings call Clerk actions and require confirmation for deletion', async () => {
  const actions = [];
  const state = [];
  let cursor = 0;
  const Settings = component('AccountSettings', {
    '../lib/parkedCarsStorage': { locationCache: { activate: async id => actions.push(['clear',id]) } },
    react: { useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], value => { state[index] = value; }];
    } },
    'react-native': native,
    'expo-image-picker': { launchImageLibraryAsync: async () => ({ assets: [{ base64: 'abc' }] }) },
    '@clerk/expo': {
      useAuth: () => ({ signOut: async () => actions.push('signOut') }),
      useReverification: action => action,
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    '../components/ProfilePhoto': () => null,
  }, 'screens');
  const user = {
    hasImage: true, passwordEnabled: true,
    setProfileImage: async data => actions.push(data),
    updatePassword: async data => actions.push(data),
    delete: async () => actions.push('delete'),
  };
  function render(inline = false) {
    cursor = 0;
    return flatten(Settings({ inline, user, onClose: () => actions.push('close') }));
  }
  async function tap(label) {
    const action = render().find(node => node.props.label === label);
    assert.ok(action && !action.props.disabled, label);
    await action.props.onPress();
  }
  await tap('Edit photo');
  await tap('Change photo');
  await tap('Edit photo');
  await tap('Remove photo');
  assert.deepEqual(actions.splice(0), [{ file: 'data:image/jpeg;base64,abc' }, { file: null }]);
  const address = {
    id: 'next', emailAddress: 'next@example.com',
    prepareVerification: async params => actions.push(params),
    attemptVerification: async ({ code }) => ({
      id: 'next', verification: { status: code === '123456' ? 'verified' : 'unverified' },
    }),
  };
  user.primaryEmailAddress = { emailAddress: 'old@example.com' };
  user.createEmailAddress = async ({ email }) => {
    assert.equal(email, address.emailAddress);
    return address;
  };
  user.update = async fields => actions.push(fields);
  const type = (label, value) => render().find(node => node.props.accessibilityLabel === label).props.onChangeText(value);
  await tap('Change email');
  const webActions = render(true).map(node => node.props.label).filter(Boolean);
  assert.ok(webActions.includes('Send code'));
  assert.ok(webActions.includes('Cancel'));
  assert.ok(!webActions.includes('Sign out'));
  assert.ok(!webActions.includes('Change password'));
  type('New email', 'OLD@example.com');
  await tap('Send code');
  assert.deepEqual(actions, []);
  type('New email', address.emailAddress);
  await tap('Send code');
  await tap('Resend code');
  assert.deepEqual(actions.splice(0), [{ strategy: 'email_code' }, { strategy: 'email_code' }]);
  type('Verification code', '000000');
  await tap('Verify and make primary');
  assert.deepEqual(actions, []);
  type('Verification code', '123456');
  await tap('Verify and make primary');
  assert.deepEqual(actions.splice(0), [{ primaryEmailAddressId: 'next' }]);
  user.primaryPhoneNumber = { phoneNumber: '+12125550111' };
  user.phoneNumbers = [{ id: 'phone', phoneNumber: '+12125550112', verification: { status: 'verified' } }];
  await tap('Change phone number');
  type('New phone number', '+1 212 555 0112');
  await tap('Send code');
  await tap('Make primary');
  assert.deepEqual(actions.splice(0), [{ primaryPhoneNumberId: 'phone' }]);
  user.username = 'alex';
  await tap('Change username');
  type('Username', 'sam');
  await tap('Save username');
  assert.deepEqual(actions.splice(0), [{ username: 'sam' }]);
  await tap('Change password');
  render().filter(node => node.type === 'TextInput').forEach((node, index) => {
    assert.ok(node.props.secureTextEntry);
    node.props.onChangeText(['old', 'new', 'different'][index]);
  });
  await tap('Save password');
  assert.deepEqual(actions, []);
  render().find(node => node.props.accessibilityLabel === 'Confirm new password').props.onChangeText('new');
  await tap('Save password');
  assert.deepEqual(actions.splice(0), [{ currentPassword: 'old', newPassword: 'new' }]);
  assert.ok(!render().some(node => node.props.label === 'Delete account'));
  render().find(node => node.props.accessibilityState?.expanded === false).props.onPress();
  await tap('Delete account');
  await tap('Cancel');
  assert.deepEqual(actions, []);
  assert.ok(!render().some(node => node.props.label === 'Delete account'));
  render().find(node => node.props.accessibilityState?.expanded === false).props.onPress();
  await tap('Delete account');
  await tap('Permanently delete account');
  assert.deepEqual(actions.splice(0), ['delete', ['clear',null], 'close']);
  await tap('Sign out');
  assert.deepEqual(actions, ['signOut', ['clear',null], 'close']);
});

test('web map panels reverse dismissal and keep parking details through the exit animation', t => {
  let cursor = 0;
  const state = [];
  let dismiss;
  let cleanup;
  const original = globalThis.window;
  t.after(() => {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  });
  globalThis.window = {
    matchMedia: () => ({ matches: true }),
    setTimeout(callback) { dismiss = callback; return 1; },
    clearTimeout() { dismiss = undefined; },
  };
  const Home = component('HomeScreen.web', {
    '@clerk/expo': {
      useAuth: () => ({ isLoaded: true, isSignedIn: true, userId: 'me' }),
      useUser: () => ({}),
    },
    'react-native': { ...native, Image: 'Image' },
    react: {
      useCallback: callback => callback,
      useRef: current => ({ current }),
      useState(initial) {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], value => { state[index] = value; }];
      },
      useEffect(effect) { cleanup?.(); cleanup = effect(); },
    },
    '../lib/mapControls.web': mapControls,
    '../hooks/useMapViewport': () => ({ isLoaded: true }),
    '../hooks/useParkedCars': () => ({}),
    '../components/ParkingAssistant': 'ParkingAssistant',
    '../components/LocationMap': 'LocationMap',
    '../components/ProfilePhoto': 'ProfilePhoto',
    './AccountScreen': 'AccountScreen',
    './AdminWorkspace.web': 'AdminWorkspace',
    './ProfileScreen': 'ProfileScreen',
  }, 'screens');
  const render = () => {
    cursor = 0;
    return flatten(Home());
  };
  const panel = () => render().find(node => node.type === 'aside');
  for (const toggle of [
    () => render().find(node => node.props.accessibilityLabel?.endsWith('account profile')).props.onPress(),
    () => render().find(node => node.type === 'ParkingAssistant').props.onOpenProfile(),
  ]) {
    toggle();
    assert.equal(panel().props.className, 'map-panel account-panel');
    assert.equal(panel().props['data-closing'], false);
    toggle();
    assert.equal(panel().props['data-closing'], true);
    assert.equal(typeof dismiss, 'function');
    toggle();
    assert.equal(panel().props['data-closing'], false);
    assert.equal(dismiss, undefined);
    toggle();
    render();
    dismiss();
    assert.equal(panel(), undefined);
  }

  const assistant = () => render().find(node => node.type === 'ParkingAssistant').props;
  assistant().onOpenProfile();
  assert.equal(panel().props.inert, false);
  const sizing = flatten(panel()).find(node => node.props.className === 'map-panel-content profile-sizing');
  assert.equal(sizing.props.inert, true);
  assert.equal(sizing.props.children.type, 'AccountScreen');
  assert.equal(sizing.props.children.props.page, 'profile');
  const cars = flatten(panel()).find(node => node.props.className === 'map-panel-content cars-content');
  assert.equal(cars.props.children.type, 'ProfileScreen');
  assistant().onParkingModeChange(true);
  const parking = () => assistant().renderParkingPanel('content');
  assert.equal(parking().props.className, 'map-panel parking-panel');
  assert.equal(parking().props.children.key, 'options');
  assistant().onPickingParkingLocationChange(true);
  assert.equal(parking().props.children.key, 'pick');
  render().find(node => node.type === 'LocationMap').props.onParkingLocationPick({ latitude: 40, longitude: -74 });
  assert.equal(parking().props.children.key, 'pin');
  assistant().onParkingSignSelect({ id: 'sign-1' });
  assert.equal(parking().props.children.key, 'sign-1');
  assistant().onParkingModeChange(false);
  assert.equal(parking().props['data-closing'], true);
  assert.equal(assistant().selectedParkingSign.id, 'sign-1');
  dismiss();
  assert.equal(assistant().isParkingMode, false);
  assert.equal(assistant().selectedParkingSign, null);
  assert.equal(assistant().selectedParkingLocation, null);
});

test('reporting a public sign sends only its ID and the report description', async () => {
  const state = [];
  let cursor = 0;
  const sent = [];
  const Report = component('ReportSign', {
    react: { useState(initial) {
      const i = cursor++;
      if (!(i in state)) state[i] = initial;
      return [state[i], value => { state[i] = value; }];
    } },
    'react-native': native,
    '../lib/parkingApi': { operationsRequest: async (_, path, method, payload) => sent.push({ path, method, payload }) },
  });
  const render = () => {
    cursor = 0;
    return Report({ sign: { id: 'public-sign', latitude: 40, longitude: -74 }, getToken: () => {} });
  };
  press(render(), 'Report a sign issue');
  press(render(), 'Removed sign');
  flatten(render()).find(node => node.type === 'TextInput').props.onChangeText('  Pole is gone  ');
  press(render(), 'Submit report');
  await Promise.resolve();
  assert.deepEqual(sent, [{ path: 'reports', method: 'POST',
    payload: { signId: 'public-sign', category: 'Removed sign', note: 'Pole is gone' } }]);
  assert.ok(flatten(render()).some(node => node.props.accessibilityRole === 'alert'));
});

test('web parking loader announces the task and keeps the illustration decorative at both sizes', () => {
  const Loader = component('ParkingLoader.web', {});
  const { renderToStaticMarkup } = require('react-dom/server');
  for (const compact of [false, true]) {
    const markup = renderToStaticMarkup(createElement(Loader, { compact, label: 'Loading map' }));
    assert.match(markup, /role="status"/);
    assert.match(markup, /<svg [^>]*aria-hidden="true"/);
    assert.match(markup, /<span>Loading map<\/span>/);
    assert.equal(markup.includes('parking-loader compact'), compact);
  }
});

test('reduced motion keeps the native loader parked without starting an animation', () => {
  const Loader = component('ParkingLoader', {
    react: { useState: initial => [initial()], useEffect: setup => setup() },
    'react-native-reanimated': { useReducedMotion: () => true },
    'react-native': { ...native, Animated: { Value: class {}, View: 'Car' } },
  });
  const tree = Loader({ label: 'Loading sign rules', compact: true });
  assert.equal(tree.props.accessibilityLabel, 'Loading sign rules');
  const car = flatten(tree).find(node => node.type === 'Car');
  assert.equal(car.props.style[1].opacity, 1);
  assert.equal(car.props.style[1].transform[0].translateX, 79);
});
