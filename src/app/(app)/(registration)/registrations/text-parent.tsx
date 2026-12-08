/**
 * "Text parent": opens the servant's Messages app with the payment reminder
 * (`payment-reminder.ts`) addressed to the kid's guardian. Shown to a Director
 * or Admin only, like payments.
 *
 * An `<a>`, not a `<button>`, because it navigates; it is slate like every other
 * action. With no usable guardian phone it says so instead of offering a link
 * that would open an empty message.
 */

import { cn } from '@/lib/utils';
import { paymentReminderText, smsUrl } from '@/lib/registration/payment-reminder';

export function TextParentLink({
  guardianName,
  guardianPhone,
  variant = 'button',
}: {
  guardianName: string | null;
  guardianPhone: string | null;
  /** `button` in the details panel; `link` inside a roster row. */
  variant?: 'button' | 'link';
}) {
  const href = smsUrl(guardianPhone, paymentReminderText(guardianName));

  if (!href) {
    return (
      <span className="block text-cis-xs font-semibold text-cis-ink-muted">No guardian phone to text</span>
    );
  }

  return (
    <a
      href={href}
      // Inside a row the whole row opens the details; a tap here should only
      // open Messages.
      onClick={(e) => e.stopPropagation()}
      className={cn(
        variant === 'button'
          ? // The panel's small outlined button, as "Record payment" and "Mark received".
            'inline-flex items-center rounded-cis-chip border-2 border-cis-ink px-3 py-[5px] text-cis-sm font-bold hover:bg-[var(--cis-hover-wash)]'
          : 'inline-flex min-h-cis-tap-min items-center whitespace-nowrap text-cis-sm font-bold text-cis-action underline underline-offset-2 hover:text-cis-action-hover',
      )}
    >
      {variant === 'button' ? 'Text parent about payment' : 'Text parent'}
    </a>
  );
}
