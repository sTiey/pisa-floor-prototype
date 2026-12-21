import { describe, expect, test } from 'vitest';
import { T } from '../text';
import { ApiError } from './api';
import { explain } from './explain';

describe('what the back office tells a person when something goes wrong (what happened, what to do)', () => {
  test('no right: who can do it instead', () => {
    expect(explain(new ApiError(403, 'no right'))).toBe(T.admin.errors.noRight);
  });

  test('a picture too big: make it smaller', () => {
    expect(explain(new ApiError(413, 'too large'))).toBe(T.admin.errors.tooBig);
  });

  test('a code already used', () => {
    expect(explain(new ApiError(409, 'code'))).toBe(T.admin.errors.conflict);
  });

  test('gone meanwhile: reload', () => {
    expect(explain(new ApiError(404, 'x'))).toBe(T.admin.errors.notFound);
  });

  test('no server answering: say so, not a code', () => {
    expect(explain(new TypeError('Failed to fetch'))).toBe(T.admin.errors.offline);
  });

  test('anything else: try again, with the code to tell SP', () => {
    expect(explain(new ApiError(500, 'boom'))).toBe(T.admin.errors.other(500));
  });
});

test('a design setting refused: what is wrong with it, in Thai', () => {
  expect(explain(new ApiError(400, 'small tiles must stay below large'))).toBe(T.admin.settings.why['small tiles must stay below large']);
  expect(explain(new ApiError(400, 'small tiles must stay below large'))).toMatch(/แผ่นเล็ก/);
});
