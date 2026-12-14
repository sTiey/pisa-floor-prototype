import { describe, expect, test } from 'vitest';
import { jobTerms } from './terms';

const none = { minimumLaborThb: 0, deliveryThb: 0, freeDeliveryFromThb: 0 };

describe('the shop\'s terms on a whole job', () => {
  test('labour under the minimum is topped up to it; nothing to lay, nothing topped up', () => {
    expect(jobTerms(4000, 9000, { ...none, minimumLaborThb: 5000 }).minimumTopThb).toBe(1000);
    expect(jobTerms(6000, 9000, { ...none, minimumLaborThb: 5000 }).minimumTopThb).toBe(0);
    expect(jobTerms(0, 9000, { ...none, minimumLaborThb: 5000 }).minimumTopThb).toBe(0);
  });

  test('delivery is charged until the goods reach the free amount; no goods, no delivery', () => {
    const t = { ...none, deliveryThb: 300, freeDeliveryFromThb: 10000 };
    expect(jobTerms(0, 9999, t).deliveryThb).toBe(300);
    expect(jobTerms(0, 10000, t).deliveryThb).toBe(0);
    expect(jobTerms(0, 0, t).deliveryThb).toBe(0);
    expect(jobTerms(0, 50000, { ...t, freeDeliveryFromThb: 0 }).deliveryThb).toBe(300);
  });

  test('says when delivery was free (a delivery charge the goods reached the free amount of)', () => {
    const t = { ...none, deliveryThb: 300, freeDeliveryFromThb: 10000 };
    expect(jobTerms(0, 10000, t).freeDelivery).toBe(true);
    expect(jobTerms(0, 9999, t).freeDelivery).toBe(false);
    expect(jobTerms(0, 50000, none).freeDelivery).toBe(false);
  });
});
