import { describe, expect, test } from 'vitest';
import { History } from './history';

describe('undo and redo', () => {
  test('keeps the last 30 steps', () => {
    const h = new History(0);
    for (let i = 1; i <= 35; i++) h.push(i);
    let n = 0;
    while (h.undo() !== null) n++;
    expect(n).toBe(30);
    expect(h.present).toBe(5);
  });

  test('undo then redo comes back; a new step after undo drops the redo', () => {
    const h = new History('a');
    h.push('b');
    h.push('c');
    expect(h.undo()).toBe('b');
    expect(h.redo()).toBe('c');
    h.undo();
    h.push('d');
    expect(h.canRedo).toBe(false);
    expect(h.undo()).toBe('b');
    expect(h.canUndo).toBe(true);
  });
});
