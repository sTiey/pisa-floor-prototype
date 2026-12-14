import { afterEach, describe, expect, test } from 'vitest';
import { mayLeave, setLeaveGuard } from './leave';

afterEach(() => setLeaveGuard(null));

describe('leaving a page with changes not saved (code review I9)', () => {
  test('nothing unsaved: leave without asking', () => {
    expect(mayLeave(() => false)).toBe(true);
  });

  test('unsaved: asked; "cancel" stays, "OK" leaves', () => {
    setLeaveGuard('มีค่าที่ยังไม่บันทึก');
    let asked = '';
    expect(mayLeave((m) => ((asked = m), false))).toBe(false);
    expect(asked).toBe('มีค่าที่ยังไม่บันทึก');
    expect(mayLeave(() => true)).toBe(true);
  });

  test('saved (guard taken off): no question', () => {
    setLeaveGuard('x');
    setLeaveGuard(null);
    expect(mayLeave(() => false)).toBe(true);
  });
});
