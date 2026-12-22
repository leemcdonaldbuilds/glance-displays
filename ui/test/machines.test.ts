// Run with: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carry, change, changesOf, configOf, draftOf, saved, stateOf, yieldTo, homeSocket, sharedScreens, twin, type Setup } from '../src/machines';

const inputs = [{ code: '0F', label: 'DisplayPort', machine: 'This PC' }, { code: '11', label: 'HDMI', machine: 'Mac' }];
const screen = (id: string, more = {}) => ({ id, name: id, model: `Dell ${id}`, kind: 'monitor' as const, w: 1920, h: 1080, hz: 60, connector: 'DisplayPort', share: 'input' as const, presence: 'here' as const, tint: '#4cc2ff', inputs, input: '0F', inUse: true, ...more });
const setup = (): Setup => ({
  displays: [screen('a'), screen('tv', { kind: 'tv', tvKey: 'auth=secret', net: '192.168.1.9', mac: 'aa:bb', inputs: undefined, faces: { screenshot: 'data:x' } })],
  scenes: [
    { id: 's1', name: 'Work', icon: '', colour: '', proven: 'p', layout: { a: { x: 0, y: 0, on: true, primary: true }, tv: { x: 1920, y: 0, on: false } }, art: { kind: 'image', src: 'data:image/png;base64,mine' } },
    { id: 's2', name: 'Couch', icon: '', colour: '', layout: { a: { x: 0, y: 0, on: false }, tv: { x: 0, y: 0, on: true, primary: true } } },
  ],
  settings: { guard: true, askTvs: true, checkUpdates: true }, sound: { favs: [], prefs: {} }, wiring: { machines: [{ id: 'self', name: 'PC', kind: 'pc', self: true }], switches: [], links: [] }, outputs: [],
});
const rev = (s: Setup, id: string) => configOf(s).scenes.find(x => x.value.id === id)!.rev;

test('the setup never carries a TV pass, an address or a picture of a screen', () => {
  const sent = JSON.stringify(configOf(setup()));
  for (const secret of ['auth=secret', '192.168.1.9', 'aa:bb', 'data:']) assert.ok(!sent.includes(secret), secret);
});
test('a change made from what is there now goes in, and keeps what was not sent', () => {
  const s = setup();
  const value = { ...configOf(s).scenes[0].value, name: 'Office' };
  const r = change(s, [{ what: 'scene', id: 's1', rev: rev(s, 's1'), value }]);
  assert.equal(r.code, 200);
  if (r.code !== 200) return;
  assert.equal(r.setup.scenes[0].name, 'Office');
  assert.equal(r.setup.scenes[0].proven, 'p');
  assert.deepEqual(r.setup.scenes[0].art, { kind: 'image', src: 'data:image/png;base64,mine' });
});
test('a change made from an old copy is refused and nothing is touched', () => {
  const s = setup();
  const old = configOf(s);
  s.scenes[0] = { ...s.scenes[0], name: 'Changed by hand' };
  const r = change(s, [{ what: 'scene', id: 's2', rev: old.scenes[1].rev, value: { ...old.scenes[1].value, name: 'X' } }, { what: 'scene', id: 's1', rev: old.scenes[0].rev, value: old.scenes[0].value }]);
  assert.deepEqual(r, { code: 409, clashes: ['scene:s1'] });
  assert.equal(s.scenes[1].name, 'Couch');
});
test('two computers can change different scenes', () => {
  const s = setup();
  const old = configOf(s);
  s.scenes[0] = { ...s.scenes[0], name: 'Changed by hand' };
  assert.equal(change(s, [{ what: 'scene', id: 's2', rev: old.scenes[1].rev, value: { ...old.scenes[1].value, name: 'X' } }]).code, 200);
});
test('a new scene, a deleted one, and never none at all', () => {
  const s = setup();
  const c = configOf(s);
  const added = change(s, [{ what: 'scene', id: 's3', rev: null, value: { ...c.scenes[1].value, id: 's3', name: 'New' } }]);
  assert.equal(added.code === 200 && added.setup.scenes.length, 3);
  assert.equal(change(s, [{ what: 'scene', id: 's1', rev: null, value: c.scenes[0].value }]).code, 409);
  const gone = c.scenes.map(x => ({ what: 'scene' as const, id: x.value.id, rev: x.rev, value: null }));
  assert.equal(change(s, gone.slice(1)).code, 200);
  assert.equal(change(s, gone).code, 422);
});
test('nonsense is refused', () => {
  const s = setup();
  const c = configOf(s);
  const scene = (value: unknown) => change(s, [{ what: 'scene', id: 's1', rev: c.scenes[0].rev, value }]).code;
  const v = c.scenes[0].value;
  assert.equal(scene({ ...v, name: ' ' }), 422);
  assert.equal(scene({ ...v, layout: { a: { x: 'far', y: 0, on: true } } }), 422);
  assert.equal(scene({ ...v, layout: { a: { x: 0, y: 0, on: false }, tv: { x: 0, y: 0, on: false } } }), 422);
  assert.equal(scene({ ...v, art: { kind: 'image', src: 'http://example.com/x.jpg' } }), 422);
  assert.equal(scene({ ...v, hotkey: 'A' }), 422);
  assert.equal(change(s, [{ what: 'display', id: 'a', rev: c.displays[0].rev, value: { name: 'x', tint: 'url(x)' } }]).code, 422);
  assert.equal(change(s, [{ what: 'peers', rev: null, value: [] }]).code, 422);
  assert.equal(change(s, 'x').code, 422);
});
test('a change to a screen cannot reach its private fields', () => {
  const s = setup();
  const c = configOf(s);
  const r = change(s, [{ what: 'display', id: 'tv', rev: c.displays[1].rev, value: { ...c.displays[1].value, name: 'Telly', tvKey: 'theirs', net: '10.0.0.1' } }]);
  assert.equal(r.code, 200);
  if (r.code === 200) { assert.equal(r.setup.displays[1].name, 'Telly'); assert.equal(r.setup.displays[1].tvKey, 'auth=secret'); assert.equal(r.setup.displays[1].net, '192.168.1.9'); }
});
test('marks do not depend on field order or on fields left empty', () => {
  const s = setup();
  const again = JSON.parse(JSON.stringify(configOf(s)));
  assert.equal(change(s, [{ what: 'scene', id: 's1', rev: again.scenes[0].rev, value: again.scenes[0].value }]).code, 200);
  const flipped = { ...s, settings: { checkUpdates: true, askTvs: true, guard: true } };
  assert.equal(configOf(flipped).settings.rev, configOf(s).settings.rev);
});
test('a shared screen can be sent while it is here and fetched while it is away', () => {
  const yes = () => ({ ok: true, through: 'Mac' });
  const [here] = sharedScreens([screen('a')], yes);
  assert.deepEqual([here.place, here.status, here.stops.map(x => x.to), here.back], ['here', 'In use', ['Mac'], undefined]);
  const [away] = sharedScreens([screen('a', { presence: 'away', input: '11' })], yes);
  assert.deepEqual([away.place, away.status, away.back], ['away', 'Showing Mac', { code: '0F', through: 'Mac' }]);
  const [lost] = sharedScreens([screen('a', { presence: 'away', input: undefined })], () => ({ ok: false, hint: 'no' }));
  assert.deepEqual([lost.place, lost.status, lost.back, lost.hint], ['lost', 'Not connected', undefined, 'no']);
  assert.equal(sharedScreens([screen('b', { inputs: [inputs[0]] })], yes).length, 0);
});
test('a switch box that can pick this computer counts as its socket', () => {
  assert.equal(homeSocket({ inputs: [{ code: '0F', label: 'DP', machine: 'This Mac or PC', via: 'Box' }] })?.code, '0F');
});
test('two monitors of the same model are never taken for one another', () => {
  const m = [{ model: 'X' }, { model: 'X' }, { model: 'Y' }];
  assert.equal(twin({ model: 'X' }, [{ model: 'X' }], m), undefined);
  assert.equal(twin({ model: 'Y' }, [{ model: 'Y' }, { model: 'Y' }], m), undefined);
  assert.equal(twin({ model: 'Y' }, m, m), m[2]);
});
test('edits here survive a change to something else over there', () => {
  const s = setup();
  const base = configOf(s);
  const d = draftOf(base);
  d.scenes = d.scenes.map(x => (x.id === 's2' ? { ...x, name: 'Sofa' } : x));
  assert.equal(changesOf(base, d).length, 1);
  s.scenes[0] = { ...s.scenes[0], name: 'By hand' };
  const fresh = configOf(s);
  const r = carry(base, d, fresh);
  assert.deepEqual(r.clashes, []);
  assert.deepEqual(r.draft.scenes.map(x => x.name), ['By hand', 'Sofa']);
  assert.equal(change(s, changesOf(fresh, r.draft)).code, 200);
});
test('when both sides changed the same scene it is named, and either can win', () => {
  const s = setup();
  const base = configOf(s);
  const d = draftOf(base);
  d.scenes = d.scenes.map(x => (x.id === 's1' ? { ...x, name: 'Mine' } : x));
  s.scenes[0] = { ...s.scenes[0], name: 'Theirs' };
  assert.equal(change(s, changesOf(base, d)).code, 409);
  const fresh = configOf(s);
  const r = carry(base, d, fresh);
  assert.deepEqual(r.clashes, ['scene:s1']);
  assert.equal(yieldTo(fresh, r.draft, r.clashes).scenes[0].name, 'Theirs');
  const kept = change(s, changesOf(fresh, r.draft));
  assert.equal(kept.code === 200 && kept.setup.scenes[0].name, 'Mine');
});
test('a scene deleted over there while edited here is a clash, not a silent return', () => {
  const s = setup();
  const base = configOf(s);
  const d = draftOf(base);
  d.scenes = d.scenes.map(x => (x.id === 's1' ? { ...x, name: 'Mine' } : x));
  s.scenes = s.scenes.slice(1);
  const fresh = configOf(s);
  const r = carry(base, d, fresh);
  assert.deepEqual(r.clashes, ['scene:s1']);
  assert.equal(yieldTo(fresh, r.draft, r.clashes).scenes.length, 1);
});
test('after a save nothing is left to send, however the other side tidied it', () => {
  const s = setup();
  const base = configOf(s);
  const sent = draftOf(base);
  sent.scenes = sent.scenes.map(x => (x.id === 's1' ? { ...x, name: ' Office ', layout: { ...x.layout, tv: { ...x.layout.tv, primary: false } } } : x));
  const r = change(s, changesOf(base, sent));
  assert.equal(r.code, 200);
  if (r.code !== 200) return;
  const fresh = configOf(r.setup);
  assert.deepEqual(changesOf(fresh, saved(sent, sent, fresh)), []);
  // An edit made while the save was on its way is still there to send.
  const later = { ...sent, settings: { ...sent.settings, guard: false } };
  assert.deepEqual(changesOf(fresh, saved(sent, later, fresh)).map(c => c.what), ['settings']);
});
test('a scene names its picture only once a small copy is ready, and never holds the picture', () => {
  const now = { name: 'PC', version: '1', os: 'windows', active: 's1' };
  assert.equal(stateOf(setup(), now).scenes[0].pic, undefined);
  const s = setup();
  s.scenes[0].art = { kind: 'image', src: 'data:image/png;base64,mine', glyph: 'E7FC' };
  const st = stateOf(s, now, { s1: 'v1', s2: 'v2' }); // s2 has no picture any more
  assert.deepEqual(st.scenes.map(x => x.pic), [{ v: 'v1', glyph: 'E7FC' }, undefined]);
  assert.ok(!JSON.stringify(st).includes('data:'));
});
