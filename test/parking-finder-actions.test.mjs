import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { transformFileSync } = require('@babel/core');
const { createElement } = require('react');
const native = Object.fromEntries(['Pressable', 'ScrollView', 'Switch', 'Text', 'TextInput', 'View'].map(name => [name, name]));
native.StyleSheet = { create: styles => styles };

function component(name, imports) {
  const { code } = transformFileSync(new URL(`../src/components/${name}.jsx`, import.meta.url).pathname, {
    configFile: false,
    babelrc: false,
    plugins: [['@babel/plugin-transform-react-jsx', { pragma: 'createElement' }], '@babel/plugin-transform-modules-commonjs'],
  });
  const exports = {};
  new Function('exports', 'require', 'createElement', code)(exports, key => imports[key], createElement);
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
