import { describe, expect, it } from 'vitest';
import { formatMobile, normaliseMobile, normaliseUpiId, smsLink, upiPayLink, whatsappLink } from '../../src/domain/contact';
import { csvCell, toCsv } from '../../src/domain/csv';

describe('mobile numbers', () => {
  it.each([
    ['9845012345', '9845012345'],
    ['98450 12345', '9845012345'],
    ['+91 98450-12345', '9845012345'],
    ['919845012345', '9845012345'],
    ['09845012345', '9845012345'],
    ['(984) 501.2345', '9845012345'],
  ])('normalises %s', (input, expected) => {
    expect(normaliseMobile(input)).toBe(expected);
  });

  it.each(['', '12345', '5845012345', '98450123456', '+1 9845012345', 'abcdefghij', '9845O12345'])('rejects %s', (input) => {
    expect(normaliseMobile(input)).toBeNull();
  });

  it('formats for display', () => {
    expect(formatMobile('9845012345')).toBe('98450 12345');
  });
});

describe('message links', () => {
  it('encodes text for WhatsApp, including Indian scripts and line breaks', () => {
    const link = whatsappLink('9845012345', 'ನಮಸ್ಕಾರ & thanks\nline 2');
    expect(link.startsWith('https://wa.me/919845012345?text=')).toBe(true);
    expect(decodeURIComponent(link.split('text=')[1] ?? '')).toBe('ನಮಸ್ಕಾರ & thanks\nline 2');
    expect(link).not.toContain(' ');
  });

  it('lets WhatsApp pick the contact when there is no number', () => {
    expect(whatsappLink('', 'hi')).toBe('https://wa.me/?text=hi');
  });

  it('builds an SMS link', () => {
    expect(smsLink('9845012345', 'a b')).toBe('sms:+919845012345?body=a%20b');
  });
});

describe('UPI', () => {
  it('normalises and validates UPI IDs', () => {
    expect(normaliseUpiId(' Shop.Name@OKAXIS ')).toBe('shop.name@okaxis');
    expect(normaliseUpiId('9845012345@ybl')).toBe('9845012345@ybl');
    for (const bad of ['', 'shop', '@okaxis', 'shop@', 'sh op@okaxis', 'shop@ok axis', 'a@b', 'shop@1bank', 'shop@@okaxis']) {
      expect(normaliseUpiId(bad)).toBeNull();
    }
  });

  it('builds an encoded payment link with the amount', () => {
    const link = upiPayLink({ upiId: 'shop@okaxis', payeeName: 'Sri Ganesh & Sons', amountPaise: 123_450, note: 'Bill INV/2026-27/001' });
    expect(link).toBe('upi://pay?pa=shop%40okaxis&pn=Sri%20Ganesh%20%26%20Sons&am=1234.50&cu=INR&tn=Bill%20INV%2F2026-27%2F001');
  });

  it('truncates long names and notes', () => {
    const link = upiPayLink({ upiId: 'a1@b', payeeName: 'x'.repeat(80), amountPaise: 100, note: 'y'.repeat(80) });
    expect(link).toContain(`pn=${'x'.repeat(50)}&`);
    expect(link).toContain(`tn=${'y'.repeat(50)}`);
  });
});

describe('CSV', () => {
  it('quotes separators and escapes quotes', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
    expect(csvCell(42)).toBe('42');
  });

  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+91 98450')).toBe("'+91 98450");
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell(-5)).toBe('-5');
  });

  it('adds a byte order mark and CRLF line ends', () => {
    expect(toCsv([['a', 'b'], ['ರವಿ', 1]])).toBe('\uFEFFa,b\r\nರವಿ,1\r\n');
  });
});
