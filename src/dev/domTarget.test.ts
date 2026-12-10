import { expect, test } from 'vitest';
import { classify, hitId, nameOf, type DomFacts } from './domTarget';

const facts = (o: Partial<DomFacts>): DomFacts => ({ coach: false, pill: null, target: null, view: false, surface: 'app', ...o });

test("a button's aria-label names it, then its title, then its words", () => {
  expect(nameOf({ label: 'ย้อน', title: 'x', text: 'y' })).toBe('ย้อน');
  expect(nameOf({ label: null, title: 'ทำซ้ำ', text: 'y' })).toBe('ทำซ้ำ');
  expect(nameOf({ label: null, title: null, text: '  เลือก\n  กระเบื้อง  →  ' })).toBe('เลือก กระเบื้อง →');
  expect(nameOf({ label: null, title: null, text: 'ก'.repeat(40) })).toHaveLength(24);
});

test('a button is dom:, a disabled one disabled:', () => {
  expect(hitId(classify(facts({ target: { name: 'ถัดไป', disabled: false } }), 0))).toBe('dom:ถัดไป');
  expect(hitId(classify(facts({ target: { name: 'ทำซ้ำ', disabled: true } }), 0))).toBe('disabled:ทำซ้ำ');
});

test('the step pill splits in three by x, past its row too', () => {
  const pill = { left: 100, width: 90, steps: 3 };
  expect(hitId(classify(facts({ pill, target: { name: 'ขั้น 1', disabled: false } }), 110))).toBe('dom:step:0');
  expect(hitId(classify(facts({ pill }), 150))).toBe('dom:step:1');
  expect(hitId(classify(facts({ pill }), 250))).toBe('dom:step:2');
  expect(hitId(classify(facts({ pill }), 20))).toBe('dom:step:0');
});

test('a card body takes the tap and does nothing: dead:', () => {
  expect(hitId(classify(facts({ surface: 'float-card' }), 0))).toBe('dead:float-card');
});

test('the 3D view itself goes on to the 3D decision', () => {
  expect(classify(facts({ view: true }), 0)).toEqual({ kind: 'view' });
});

test('anywhere on the first-run guide closes it', () => {
  expect(hitId(classify(facts({ coach: true, target: { name: 'เข้าใจแล้ว', disabled: false } }), 0))).toBe('coach');
});
