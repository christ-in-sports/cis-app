import { paymentReminderText, smsUrl, stillOwes } from './payment-reminder';

describe('paymentReminderText', () => {
  it('greets the guardian by first name and carries the fee and both links', () => {
    expect(paymentReminderText('Mariam Guirguis')).toBe(
      'Hi Mariam, hope you are doing well! Just reaching out to remind you of the outstanding ' +
        'CIS registration payment for your kids. Fee is $100 per kid, and you can pay through ' +
        'Venmo, PayPal or cash to Maria Ehab or Joseph Tadrous.\n\n' +
        'Venmo: https://venmo.com/u/CIS-stantonios\n' +
        'PayPal: https://paypal.me/ChristinSports/',
    );
  });

  it('says just "Hi" with no guardian name, and drops the fee line when there is no fee', () => {
    const text = paymentReminderText('  ', null);
    expect(text.startsWith('Hi, hope you are doing well!')).toBe(true);
    expect(text).toContain('for your kids. You can pay through Venmo');
    expect(text).not.toContain('Fee is');
  });
});

describe('smsUrl', () => {
  it('builds a link both iOS and Android open, with the message encoded', () => {
    expect(smsUrl('(510) 555-0111', 'Hi Mariam, $100 & thanks')).toBe(
      'sms:+15105550111?&body=Hi%20Mariam%2C%20%24100%20%26%20thanks',
    );
  });

  it('accepts a leading 1, and refuses a number it cannot dial', () => {
    expect(smsUrl('1-510-555-0111', 'x')).toBe('sms:+15105550111?&body=x');
    expect(smsUrl('555-0111', 'x')).toBeNull();
    expect(smsUrl(null, 'x')).toBeNull();
  });
});

describe('stillOwes', () => {
  it('is true until the recorded payments reach the fee', () => {
    expect(stillOwes([])).toBe(true);
    expect(stillOwes([{ amount_cents: 5000 }])).toBe(true);
    expect(stillOwes([{ amount_cents: 5000 }, { amount_cents: 5000 }])).toBe(false);
  });
});
