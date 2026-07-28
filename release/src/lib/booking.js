export function calculatePackagePrice(pkg, guestCount) {
  const guests = Number(guestCount);
  if (!Number.isInteger(guests) || guests < 1) throw new Error('Guest count must be a positive whole number.');
  if (!pkg) return { subtotal: 0, depositDue: 0, balanceDue: 0, extraGuests: 0 };
  const basePrice = Number(pkg.base_price || 0);
  const includedGuests = Math.max(1, Number(pkg.included_guests || 1));
  const additionalGuestPrice = Number(pkg.additional_guest_price || 0);
  const extraGuests = Math.max(0, guests - includedGuests);
  const subtotal = roundMoney(basePrice + extraGuests * additionalGuestPrice);
  let depositDue = 0;
  if (pkg.deposit_type === 'full') depositDue = subtotal;
  else if (pkg.deposit_type === 'fixed') depositDue = Math.min(subtotal, Number(pkg.deposit_value || 0));
  else depositDue = Math.min(subtotal, subtotal * Number(pkg.deposit_value || 0) / 100);
  depositDue = roundMoney(depositDue);
  return { subtotal, depositDue, balanceDue: roundMoney(subtotal - depositDue), extraGuests };
}

export function canYachtAccommodate(yacht, guestCount) {
  return Boolean(yacht?.active) && Number(yacht.capacity) >= Number(guestCount);
}

export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}
