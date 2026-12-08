/**
 * The payment reminder a Director or Admin texts a parent from the CISers list.
 *
 * The text opens in the servant's own Messages app through an `sms:` link, ready
 * to send from their own number: nothing is sent by the app, so there is no
 * texting service, no cost and no opt-out list to keep, and the parent sees a
 * number they may recognise. The phone number stays on the device.
 */

import {
  PAYPAL_URL,
  REGISTRATION_FEE_CENTS,
  VENMO_PROFILE_URL,
  formatCents,
} from './payment';

/**
 * The first Sunday of the season, as the reminder words it: the payment is due
 * before then. Change it each season.
 */
export const SEASON_START = 'Jan 3rd';

/** The guardian's first name, or nothing when no name was given. */
function firstName(guardianName: string | null | undefined): string {
  return (guardianName ?? '').trim().split(/\s+/)[0] ?? '';
}

/**
 * The reminder, worded by the program. It names no kid and no amount owed: it
 * goes to a family, which may have several kids, and the fee line covers them all.
 */
export function paymentReminderText(
  guardianName: string | null | undefined,
  feeCents: number | null = REGISTRATION_FEE_CENTS,
): string {
  const name = firstName(guardianName);
  const fee = feeCents === null ? '' : `Fee is ${formatCents(feeCents)} per kid, and you`;
  return [
    `Hi${name ? ` ${name}` : ''}! 😊`,
    '',
    'This is a friendly reminder that we have not yet received the complete payment for the CIS ' +
      'Season Registration.',
    '',
    `Please note that our season starts on ${SEASON_START}, and the payment has to be received ` +
      'before that date.',
    '',
    `${fee || 'You'} can pay through Venmo, PayPal or cash to Maria Ehab or Joseph Tadrous.`,
    '',
    `Venmo: ${VENMO_PROFILE_URL}`,
    `PayPal: ${PAYPAL_URL}`,
    '',
    'If you have any questions or concerns, please let us know as soon as possible so we can ' +
      'assist you.',
    '',
    'Thank you for your understanding and prompt attention to this matter!',
    '',
    'God bless,',
    'CIS Family',
  ].join('\n');
}

/**
 * An `sms:` link to `phone` with `body` filled in, or null when the number is not
 * a US number we can dial. `?&body=` is the one form both iOS and Android read.
 */
export function smsUrl(phone: string | null | undefined, body: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  const national = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  if (national.length !== 10) return null;
  return `sms:+1${national}?&body=${encodeURIComponent(body)}`;
}

/** What the family still owes for this kid: the fee less what was recorded. */
export function stillOwes(
  payments: ReadonlyArray<{ amount_cents: number }>,
  feeCents: number | null = REGISTRATION_FEE_CENTS,
): boolean {
  const paid = payments.reduce((sum, p) => sum + p.amount_cents, 0);
  return feeCents === null ? payments.length === 0 : paid < feeCents;
}
