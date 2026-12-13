// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { status } from '../static/assets/hours.js';

const cfg = JSON.parse(readFileSync(new URL('../content/site.json', import.meta.url)));
// Algiers is UTC+1 all year. 2026-12-18 is a Friday, 2026-12-19 a Saturday.
const at = (iso) => status(cfg, new Date(iso + '+01:00'));

test('Friday 13:00 is the midday break', () => {
  assert.deepEqual(at('2026-12-18T13:00'), { open: false, next: '14:30', dayOffset: 0, day: 'fri' });
});
test('Friday 23:30 is open until midnight', () => {
  assert.deepEqual(at('2026-12-18T23:30'), { open: true, until: '00:00' });
});
test('Saturday 00:30 is closed, opens 08:00', () => {
  assert.deepEqual(at('2026-12-19T00:30'), { open: false, next: '08:00', dayOffset: 0, day: 'sat' });
});
test('Saturday 23:30 is closed, opens Sunday 10:00', () => {
  assert.deepEqual(at('2026-12-19T23:30'), { open: false, next: '10:00', dayOffset: 1, day: 'sun' });
});
test('Sunday 22:59 is open until 23:00', () => {
  assert.deepEqual(at('2026-12-20T22:59'), { open: true, until: '23:00' });
});
test('special closed day and Ramadan override the week', () => {
  const c = { ...cfg, specialDays: [{ date: '2026-12-20', hours: [] }], ramadan: { start: '2026-12-21', end: '2026-12-22', hours: [['20:00', '01:00']] } };
  assert.equal(status(c, new Date('2026-12-20T12:00+01:00')).open, false);
  assert.deepEqual(status(c, new Date('2026-12-22T00:30+01:00')), { open: true, until: '01:00' });
  assert.deepEqual(status(c, new Date('2026-12-21T12:00+01:00')), { open: false, next: '20:00', dayOffset: 0, day: 'mon' });
});
