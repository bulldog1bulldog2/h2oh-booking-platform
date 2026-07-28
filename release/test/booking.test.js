import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePackagePrice, canYachtAccommodate } from '../src/lib/booking.js';

test('calculates extra guest pricing and percentage deposit', () => {
  const result = calculatePackagePrice({ base_price: 1000, included_guests: 10, additional_guest_price: 50, deposit_type: 'percentage', deposit_value: 25 }, 14);
  assert.deepEqual(result, { subtotal: 1200, depositDue: 300, balanceDue: 900, extraGuests: 4 });
});

test('fixed deposit never exceeds subtotal', () => {
  const result = calculatePackagePrice({ base_price: 200, included_guests: 2, additional_guest_price: 0, deposit_type: 'fixed', deposit_value: 500 }, 2);
  assert.equal(result.depositDue, 200);
  assert.equal(result.balanceDue, 0);
});

test('filters yachts by active status and legal capacity', () => {
  assert.equal(canYachtAccommodate({ active: true, capacity: 28 }, 28), true);
  assert.equal(canYachtAccommodate({ active: true, capacity: 28 }, 29), false);
  assert.equal(canYachtAccommodate({ active: false, capacity: 80 }, 20), false);
});
