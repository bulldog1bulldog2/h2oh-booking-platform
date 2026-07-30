import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBookingPrice, calculatePackagePrice, canYachtAccommodate } from '../src/lib/booking.js';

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

test('applies marina fee, holiday markup, and card fee', () => {
  const result = calculateBookingPrice({
    pkg: { base_price: 1000, included_guests: 10, additional_guest_price: 50, deposit_type: 'percentage', deposit_value: 25 },
    guestCount: 12,
    adults: 8,
    children5Plus: 2,
    childrenUnder5: 2,
    charterDate: '2026-12-25T12:00:00',
    marinaFeePerGuest: 20,
    holidayRules: [{ id: 1, name: 'Christmas Day', month: 12, day: 25, markup_percent: 50, active: true }],
    paymentMethod: { fee_type: 'percentage', fee_value: 3.5 }
  });
  assert.equal(result.preHolidaySubtotal, 1100);
  assert.equal(result.holidayMarkup, 550);
  assert.equal(result.marinaFee, 200);
  assert.equal(result.processingFee, 64.75);
  assert.equal(result.subtotal, 1914.75);
  assert.equal(result.depositDue, 478.69);
});

test('children under five do not incur marina fee', () => {
  const result = calculateBookingPrice({
    pkg: { base_price: 500, included_guests: 4, additional_guest_price: 0, deposit_type: 'full', deposit_value: 0 },
    guestCount: 4,
    adults: 2,
    children5Plus: 0,
    childrenUnder5: 2,
    marinaFeePerGuest: 20
  });
  assert.equal(result.marinaEligibleGuests, 2);
  assert.equal(result.marinaFee, 40);
});
