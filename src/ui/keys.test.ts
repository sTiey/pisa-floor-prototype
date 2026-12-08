import { expect, test } from 'vitest';
import { isTypingTarget, shortcutOf } from './keys';

const k = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }> = {}) => ({ key, ctrlKey: false, metaKey: false, shiftKey: false, ...mods });

test('undo and redo, with Ctrl or Cmd', () => {
  expect(shortcutOf(k('z', { ctrlKey: true }))).toBe('undo');
  expect(shortcutOf(k('z', { metaKey: true }))).toBe('undo');
  expect(shortcutOf(k('Z', { ctrlKey: true, shiftKey: true }))).toBe('redo');
});

test('delete and close; anything else is nothing', () => {
  expect(shortcutOf(k('Delete'))).toBe('delete');
  expect(shortcutOf(k('Backspace'))).toBe('delete');
  expect(shortcutOf(k('Escape'))).toBe('close');
  expect(shortcutOf(k('z'))).toBeNull();
  expect(shortcutOf(k('a', { ctrlKey: true }))).toBeNull();
});

test('typing in a field (or the number pad) is not a shortcut', () => {
  expect(isTypingTarget({ tagName: 'INPUT', isContentEditable: false, closest: () => null } as unknown as EventTarget)).toBe(true);
  expect(isTypingTarget({ tagName: 'DIV', isContentEditable: false, closest: () => null } as unknown as EventTarget)).toBe(false);
  expect(isTypingTarget({ tagName: 'BUTTON', isContentEditable: false, closest: (s: string) => (s === '.keypad' ? {} : null) } as unknown as EventTarget)).toBe(true);
  expect(isTypingTarget(null)).toBe(false);
});
