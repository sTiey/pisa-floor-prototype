import { describe, expect, test } from 'vitest';
import { csvRecords, parseCsv } from './csv';

describe('CSV', () => {
  test('quotes, commas inside quotes, a doubled quote, CRLF', () => {
    expect(parseCsv('a,"b,c",""""\r\n1,2,3')).toEqual([['a', 'b,c', '"'], ['1', '2', '3']]);
  });

  test('a line break inside quotes stays in the cell; a BOM is dropped', () => {
    expect(parseCsv('﻿x,y\n"one\ntwo",z\n')).toEqual([['x', 'y'], ['one\ntwo', 'z']]);
  });

  test('records by header, blank rows skipped', () => {
    expect(csvRecords('code,name\nA1,One\n,\nB2,Two')).toEqual([{ code: 'A1', name: 'One' }, { code: 'B2', name: 'Two' }]);
  });
});
