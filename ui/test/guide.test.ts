// Run with: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import './browser';
import type { Display, Placement, Scene, Wiring } from '../src/data';
import { achieved, IDEAS, remaining, startGuide, tick, withOnly, type Facts } from '../src/guide';

const screen = (id: string, kind: Display['kind'] = 'monitor'): Display => ({ id, name: id, model: id, kind, w: 1920, h: 1080, hz: 60, connector: 'HDMI', share: 'none', presence: 'here', tint: '#4cc2ff' });
const displays = [screen('a'), screen('b'), screen('tv', 'tv')];
const layout: Record<string, Placement> = { a: { x: 0, y: 0, on: true, primary: true }, b: { x: 1920, y: 0, on: true }, tv: { x: 3840, y: 0, on: false } };
const scene = (id: string, more: Partial<Scene> = {}): Scene => ({ id, name: id, icon: '', colour: '', layout, ...more });
const alone: Wiring = { machines: [{ id: 'self', name: 'PC', kind: 'pc', self: true }], switches: [], links: [{ from: 'self', to: 'a::', auto: true }] };
const facts = (more: Partial<Facts> = {}): Facts => ({ scenes: [scene('s1')], peers: [], wiring: alone, favs: [], ...more });
const on = (l: Record<string, Placement>) => Object.keys(l).filter(id => l[id].on).sort();
const mains = (l: Record<string, Placement>) => Object.keys(l).filter(id => l[id].on && l[id].primary);

test('a new setup has nothing done, and the cables Glance works out itself do not count', () => {
  assert.deepEqual(achieved(facts()), []);
  assert.deepEqual(achieved(facts({ scenes: [scene('s1', { proven: 'p' })] })), []); // kept a layout, but there is nothing to switch to
});
test('each item is ticked by what is set up', () => {
  const wiring = { ...alone, machines: [...alone.machines, { id: 'm', name: 'Mac', kind: 'mac' as const }] };
  assert.deepEqual(achieved(facts({ wiring })), []); // added, but not plugged into anything
  assert.deepEqual(achieved(facts({ scenes: [scene('s1'), scene('s2', { proven: 'p' })], peers: [{}], favs: ['x'], wiring: { ...wiring, links: [{ from: 'm', to: 'b::' }] } })), ['scene', 'switch', 'computer', 'cables', 'sound']);
});
test('someone who had Glance before gets the list folded, with what they have ticked', () => {
  const g = startGuide(undefined, facts({ scenes: [scene('s1'), scene('s2')] }));
  assert.deepEqual([g.open, g.hidden, g.done], [false, undefined, ['screens', 'scene']]);
});
test('a saved list keeps what was done, left out and hidden', () => {
  const g = startGuide({ done: ['screens', 'scene'], skipped: ['cables'], hidden: true, open: true }, facts());
  assert.deepEqual(g, { done: ['screens', 'scene'], skipped: ['cables'], hidden: true, open: true });
  assert.ok(!remaining(g).some(t => ['scene', 'cables'].includes(t.id)));
});
test('doing something that was left out puts it back as done', () => {
  const g = tick({ done: [], skipped: ['phone', 'sound'] }, ['phone']);
  assert.deepEqual([g.done, g.skipped], [['phone'], ['sound']]);
  assert.equal(tick(g, ['phone']), g); // nothing new, so nothing to save
});
test('every idea gives a scene with at least one screen and exactly one main', () => {
  for (const set of [displays, [displays[0]], [displays[2]], displays.slice(0, 2)]) for (const i of IDEAS) {
    const from = Object.fromEntries(set.map((d, n) => [d.id, { x: n * 1920, y: 0, on: n === 0, primary: n === 0 || undefined }]));
    const ids = i.screens(set, set[0].id), l = withOnly(from, set, ids);
    assert.deepEqual(on(l), [...ids].sort(), i.id);
    assert.equal(mains(l).length, 1, i.id);
  }
});
test('film uses only the TV, and work leaves it out again', () => {
  const idea = (id: string) => IDEAS.find(i => i.id === id)!.screens(displays, 'a');
  const film = withOnly(layout, displays, idea('film'));
  assert.deepEqual([on(film), mains(film)], [['tv'], ['tv']]);
  const work = withOnly(film, displays, idea('work'));
  assert.deepEqual([on(work), mains(work).length], [['a', 'b'], 1]);
  assert.deepEqual(on(layout), ['a', 'b']); // the scene it started from is untouched
});
