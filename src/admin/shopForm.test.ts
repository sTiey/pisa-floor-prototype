import { describe, expect, test } from 'vitest';
import { addFeature, lineChange, mapsLink, phoneChange, placeChange, readCoord, readPlace, textChange } from './shopForm';

describe('the shop\'s place typed in (UX review 2)', () => {
  test('decimals as typed, blank = no place', () => {
    expect(readCoord('7.0086', 'lat')).toBe(7.0086);
    expect(readCoord('100.4747', 'lng')).toBe(100.4747);
    expect(readCoord(' ', 'lat')).toBeUndefined();
  });

  test('outside the earth\'s range or not a number: bad', () => {
    expect(readCoord('91', 'lat')).toBe('bad');
    expect(readCoord('200', 'lng')).toBe('bad');
    expect(readCoord('เจ็ด', 'lat')).toBe('bad');
  });
});

describe('the shop\'s place in one field: a pair of numbers or a Google Maps link', () => {
  test('"lat, lng" or "lat lng"', () => {
    expect(readPlace('7.0086, 100.4747')).toEqual({ kind: 'place', lat: 7.0086, lng: 100.4747 });
    expect(readPlace(' 13.7563 100.5018 ')).toEqual({ kind: 'place', lat: 13.7563, lng: 100.5018 });
  });

  test('the place in a Google Maps link, as its address bar or its share link writes it', () => {
    expect(readPlace('https://www.google.com/maps/place/TK/@7.0086123,100.4747456,17z/data=!3m1')).toEqual({ kind: 'place', lat: 7.0086123, lng: 100.4747456 });
    expect(readPlace('https://maps.google.com/?q=7.0086,100.4747')).toEqual({ kind: 'place', lat: 7.0086, lng: 100.4747 });
    expect(readPlace('https://www.google.com/maps/place/x/data=!3d7.01!4d100.47')).toEqual({ kind: 'place', lat: 7.01, lng: 100.47 });
  });

  test('a link with both the map\'s centre and the shop\'s pin: the pin', () => {
    expect(readPlace('https://www.google.com/maps/place/TK/@7.0201,100.46,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d7.0086!4d100.4747')).toEqual({ kind: 'place', lat: 7.0086, lng: 100.4747 });
  });

  test('a short share link holds no place to read: said as such', () => {
    expect(readPlace('https://maps.app.goo.gl/AbCdEf123')).toEqual({ kind: 'short' });
  });

  test('blank = no place; one number, or out of range: bad', () => {
    expect(readPlace('  ')).toEqual({ kind: 'none' });
    expect(readPlace('7.0086').kind).toBe('bad');
    expect(readPlace('95, 100').kind).toBe('bad');
    expect(readPlace('หาดใหญ่').kind).toBe('bad');
  });

  test('leaving the field: a new place saved, blank takes it off, the same text nothing, a short link refused with its reason', () => {
    expect(placeChange('7.0086, 100.4747', '')).toEqual({ kind: 'save', value: { lat: 7.0086, lng: 100.4747 } });
    expect(placeChange('', '7.0086, 100.4747')).toEqual({ kind: 'save', value: null });
    expect(placeChange('7.0086, 100.4747', '7.0086, 100.4747')).toEqual({ kind: 'none' });
    expect(placeChange('https://maps.app.goo.gl/x', '')).toMatchObject({ kind: 'bad', why: expect.any(String) });
  });

  test('a link to look at the place on the map', () => {
    expect(mapsLink(7.0086, 100.4747)).toBe('https://www.google.com/maps?q=7.0086,100.4747');
  });
});

describe('phone and LINE', () => {
  test('a Thai number: 9 digits for a landline, 10 for a mobile, dashes and spaces as people write them; more than one with commas', () => {
    expect(phoneChange('074-123-456', '')).toEqual({ kind: 'save', value: '074-123-456' });
    expect(phoneChange(' 081 234 5678 ', '')).toEqual({ kind: 'save', value: '081 234 5678' });
    expect(phoneChange('+66 81 234 5678', '')).toEqual({ kind: 'save', value: '+66 81 234 5678' });
    expect(phoneChange('074-123456, 081-2345678', '')).toEqual({ kind: 'save', value: '074-123456, 081-2345678' });
  });
  test('too short, too long or letters: bad; blank = none', () => {
    expect(phoneChange('12345', '').kind).toBe('bad');
    expect(phoneChange('081-234-56789', '').kind).toBe('bad');
    expect(phoneChange('โทร 081', '').kind).toBe('bad');
    expect(phoneChange('', '074-123-456')).toEqual({ kind: 'save', value: '' });
  });
  test('a LINE link gives its ID; a short LINE link cannot, and says so', () => {
    expect(lineChange('https://line.me/R/ti/p/@tkhomebase', '')).toEqual({ kind: 'save', value: '@tkhomebase' });
    expect(lineChange('https://line.me/ti/p/~tk.home', '')).toEqual({ kind: 'save', value: 'tk.home' });
    expect(lineChange('https://lin.ee/AbC123', '')).toMatchObject({ kind: 'bad', why: expect.any(String) });
  });

  test('a LINE ID as written, "LINE" or "ID:" in front taken off; spaces or Thai letters: bad', () => {
    expect(lineChange('@tkhomebase', '')).toEqual({ kind: 'save', value: '@tkhomebase' });
    expect(lineChange('LINE: tk.home_01', '')).toEqual({ kind: 'save', value: 'tk.home_01' });
    expect(lineChange('tk home', '').kind).toBe('bad');
    expect(lineChange('ร้านทีเค', '').kind).toBe('bad');
    expect(lineChange('', '@tk')).toEqual({ kind: 'save', value: '' });
  });
});

describe('words and features', () => {
  test('a text kept trimmed; a required one refuses blank', () => {
    expect(textChange(' TK Homebase ', 'TK', true)).toEqual({ kind: 'save', value: 'TK Homebase' });
    expect(textChange('', 'TK', true).kind).toBe('bad');
    expect(textChange('', 'ถนนเพชรเกษม', false)).toEqual({ kind: 'save', value: '' });
  });
  test('a feature added once, trimmed; one already there or blank adds nothing', () => {
    expect(addFeature(['มีโชว์รูม'], ' ส่งถึงหน้างาน ')).toEqual(['มีโชว์รูม', 'ส่งถึงหน้างาน']);
    expect(addFeature(['มีโชว์รูม'], 'มีโชว์รูม')).toEqual(['มีโชว์รูม']);
    expect(addFeature(['มีโชว์รูม'], '  ')).toEqual(['มีโชว์รูม']);
  });
});
