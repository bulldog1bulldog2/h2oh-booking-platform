export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function calculatePackagePrice(pkg, guestCount) {
  const guests = Number(guestCount);
  if (!Number.isInteger(guests) || guests < 1) throw new Error('Guest count must be a positive whole number.');
  if (!pkg) return { subtotal: 0, depositDue: 0, balanceDue: 0, extraGuests: 0 };
  const basePrice = Number(pkg.base_price || 0);
  const includedGuests = Math.max(1, Number(pkg.included_guests || 1));
  const additionalGuestPrice = Number(pkg.additional_guest_price || 0);
  const extraGuests = Math.max(0, guests - includedGuests);
  const subtotal = roundMoney(basePrice + extraGuests * additionalGuestPrice);
  const depositDue = calculateDeposit(subtotal, pkg.deposit_type, pkg.deposit_value);
  return { subtotal, depositDue, balanceDue: roundMoney(subtotal - depositDue), extraGuests };
}

export function calculateDeposit(total, depositType = 'percentage', depositValue = 0) {
  const amount = Number(total || 0);
  let deposit = 0;
  if (depositType === 'full') deposit = amount;
  else if (depositType === 'fixed') deposit = Number(depositValue || 0);
  else deposit = amount * Number(depositValue || 0) / 100;
  return roundMoney(Math.max(0, Math.min(amount, deposit)));
}

export function calculateBookingPrice({
  pkg,
  guestCount,
  adults = 0,
  children5Plus = 0,
  childrenUnder5 = 0,
  charterDate,
  marinaFeePerGuest = 20,
  holidayRules = [],
  paymentMethod = null,
  addOns = []
}) {
  const guests = Number(guestCount);
  const ageTotal = Number(adults) + Number(children5Plus) + Number(childrenUnder5);
  if (!Number.isInteger(guests) || guests < 1) throw new Error('Guest count must be a positive whole number.');
  if (ageTotal > 0 && ageTotal !== guests) throw new Error('Guest age breakdown must equal total guest count.');

  const packagePrice = calculatePackagePrice(pkg, guests);
  const addOnTotal = roundMoney(addOns.reduce((sum, item) => sum + Number(item.total ?? item.price ?? 0), 0));
  const preHolidaySubtotal = roundMoney(packagePrice.subtotal + addOnTotal);
  const holidayRule = findHolidayRule(charterDate, holidayRules);
  const holidayMarkup = roundMoney(preHolidaySubtotal * Number(holidayRule?.markup_percent || 0) / 100);
  const marinaEligibleGuests = ageTotal > 0 ? Number(adults) + Number(children5Plus) : guests;
  const marinaFee = roundMoney(marinaEligibleGuests * Number(marinaFeePerGuest || 0));
  const processingBase = roundMoney(preHolidaySubtotal + holidayMarkup + marinaFee);
  const processingFee = paymentMethod?.fee_type === 'fixed'
    ? roundMoney(Number(paymentMethod.fee_value || 0))
    : roundMoney(processingBase * Number(paymentMethod?.fee_value || 0) / 100);
  const total = roundMoney(processingBase + processingFee);
  const depositDue = calculateDeposit(total, pkg?.deposit_type, pkg?.deposit_value);

  return {
    basePrice: roundMoney(Number(pkg?.base_price || 0)),
    extraGuests: packagePrice.extraGuests,
    extraGuestAmount: roundMoney(packagePrice.subtotal - Number(pkg?.base_price || 0)),
    addOnTotal,
    preHolidaySubtotal,
    holidayRule: holidayRule ? { id: holidayRule.id, name: holidayRule.name, markupPercent: Number(holidayRule.markup_percent) } : null,
    holidayMarkup,
    marinaEligibleGuests,
    marinaFee,
    processingFee,
    subtotal: total,
    depositDue,
    balanceDue: roundMoney(total - depositDue)
  };
}

export function findHolidayRule(dateValue, holidayRules = []) {
  if (!dateValue) return null;
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return holidayRules.find(rule => rule.active !== false && Number(rule.month) === month && Number(rule.day) === day) || null;
}

export function canYachtAccommodate(yacht, guestCount) {
  return Boolean(yacht?.active) && Number(yacht.capacity) >= Number(guestCount);
}
