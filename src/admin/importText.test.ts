import { describe, expect, test } from 'vitest';
import { T } from '../text';
import { issueText, rowIssueText, valueText } from './importText';

describe('the import preview in the shop\'s words (UX review 9)', () => {
  test('values as the back office shows them, not as the program stores them', () => {
    expect(valueText('rectified', 'true')).toBe('ใช่');
    expect(valueText('rectified', 'false')).toBe('ไม่');
    expect(valueText('finish', 'matte')).toBe(T.finish.matte);
    expect(valueText('look', 'stone')).toBe(T.looks.stone);
    expect(valueText('materialType', 'wall-ceramic')).toBe('กระเบื้องผนัง');
    expect(valueText('priceUnit', 'm2')).toBe('ตร.ม.');
    expect(valueText('priceThb', '1290')).toBe('1,290');
  });

  test('an unreadable kind of material says which kinds there are', () => {
    expect(issueText('bad:materialType')).toContain('เซรามิก/พอร์ซเลน');
    expect(issueText('bad:materialType')).toContain('กระเบื้องผนัง');
  });

  test('a missing field and a check problem in words', () => {
    expect(issueText('missing:code')).toBe(T.admin.importPage.missing(T.admin.products.fields.code));
    expect(issueText('m2-per-box-mismatch')).toBe(T.admin.products.issues['m2-per-box-mismatch']);
  });

  test('a look or a face that cannot be read says which words work', () => {
    expect(issueText('bad:look')).toContain(T.looks.stone);
    expect(issueText('bad:finish')).toContain(T.finish.matte);
  });

  test('with the row in hand, an unreadable value is quoted back as typed', () => {
    const rec = { รหัสสินค้า: 'A1', ลาย: 'หินอ่อนลาย' };
    expect(rowIssueText('bad:look', rec)).toContain('“หินอ่อนลาย”');
    expect(rowIssueText('missing:name', rec)).toBe(issueText('missing:name'));
  });
});
