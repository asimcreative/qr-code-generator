import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  textPayload, urlPayload, wifiPayload, escapeWifi, normalisePhone, whatsappPayload, phonePayload, smsPayload,
  emailPayload, vcardPayload, escapeVcard, upiPayload, parseAmount, bankPayload, formatMoney, geoPayload,
  buildPayload, PRESETS,
} from '../js/lib/presets.js';
import { validateIban, formatIban, compactIban, ibanMod97 } from '../js/lib/iban.js';

test('text passes through unchanged', () => {
  assert.equal(textPayload({ text: '  spaced  ' }).payload, '  spaced  ');
  assert.deepEqual(textPayload({ text: '' }).errors, ['Enter some text.']);
});

test('url adds https and validates', () => {
  assert.equal(urlPayload({ url: 'asimsaleem.dev' }).payload, 'https://asimsaleem.dev');
  assert.equal(urlPayload({ url: ' https://example.com/a?b=1 ' }).payload, 'https://example.com/a?b=1');
  assert.equal(urlPayload({ url: 'http://example.com' }).warnings.length, 1);
  assert.equal(urlPayload({ url: 'mailto:x@example.com' }).payload, 'mailto:x@example.com');
  assert.equal(urlPayload({ url: 'intranet' }).warnings.length, 1);
  assert.equal(urlPayload({ url: 'exa mple.com' }).errors.length, 1);
  assert.equal(urlPayload({ url: '' }).errors.length, 1);
});

test('url with a port but no scheme still gets https', () => {
  assert.equal(urlPayload({ url: 'example.com:8080/menu' }).payload, 'https://example.com:8080/menu');
  assert.equal(urlPayload({ url: 'shop.example.com:8443?table=4' }).payload, 'https://shop.example.com:8443?table=4');
  assert.equal(urlPayload({ url: 'localhost:3000' }).payload, 'https://localhost:3000');
  // Real schemes are left alone.
  assert.equal(urlPayload({ url: 'tel:12345' }).payload, 'tel:12345');
  assert.equal(urlPayload({ url: 'mailto:x@example.com' }).payload, 'mailto:x@example.com');
  assert.equal(urlPayload({ url: 'example.com:99999' }).errors.length, 1);
});

test('wifi payload and escaping', () => {
  assert.equal(wifiPayload({ ssid: 'Home', password: 'correct horse' }).payload, 'WIFI:T:WPA;S:Home;P:correct horse;;');
  assert.equal(
    wifiPayload({ ssid: 'Cafe;Guest', password: 'a\\b:c,d"e', hidden: true }).payload,
    'WIFI:T:WPA;S:Cafe\\;Guest;P:a\\\\b\\:c\\,d\\"e;H:true;;',
  );
  assert.equal(wifiPayload({ ssid: 'Open', security: 'nopass' }).payload, 'WIFI:T:nopass;S:Open;;');
  assert.equal(wifiPayload({ ssid: 'Lab', password: 'ABCDEF1234', security: 'WEP' }).payload, 'WIFI:T:WEP;S:Lab;P:"ABCDEF1234";;');
  assert.equal(wifiPayload({ ssid: 'CAFE', password: '12345678' }).payload, 'WIFI:T:WPA;S:"CAFE";P:"12345678";;');
  assert.equal(escapeWifi('a;b,c:d\\e"f'), 'a\\;b\\,c\\:d\\\\e\\"f');
});

test('wifi checks', () => {
  assert.ok(wifiPayload({ ssid: '', password: 'x' }).errors.includes('Enter the network name (SSID).'));
  assert.equal(wifiPayload({ ssid: 'Home' }).errors.length, 1);
  assert.equal(wifiPayload({ ssid: 'Home', password: 'short' }).warnings.length, 1);
  assert.equal(wifiPayload({ ssid: 'Home', password: 'x', security: 'TKIP' }).errors.length, 1);
  assert.equal(wifiPayload({ ssid: 'Home', password: 'x' }).payload, 'WIFI:T:WPA;S:Home;P:x;;');
  assert.equal(wifiPayload({ ssid: 'Home', password: 'bad' , security: 'WEP' }).warnings.length, 2);
});

test('phone numbers: Pakistani local, international and 00 prefixes', () => {
  assert.equal(normalisePhone('0300 0000000').digits, '923000000000');
  assert.equal(normalisePhone('+92 (300) 000-0000').digits, '923000000000');
  assert.equal(normalisePhone('0092 300 0000000').digits, '923000000000');
  assert.equal(normalisePhone('021 3000 0000').digits, '922130000000');
  assert.equal(normalisePhone('+44 20 7946 0000').digits, '442079460000');
  assert.equal(normalisePhone('07946 000000', '44').digits, '447946000000');
  assert.equal(normalisePhone('0300 000000').warning !== undefined, true);
  assert.ok(normalisePhone('').error);
  assert.ok(normalisePhone('0300-CALL-NOW').error);
  assert.ok(normalisePhone('92+300').error);
  assert.ok(normalisePhone('123').error);
});

test('phone numbers drop a trunk 0 written after the country code', () => {
  const pk = normalisePhone('+92 0300 0000000');
  assert.equal(pk.digits, '923000000000');
  assert.match(pk.warning, /Removed the 0 after \+92/);
  assert.equal(normalisePhone('0092 0300 0000000').digits, '923000000000');
  assert.equal(normalisePhone('+44 (0)20 7946 0000').digits, '442079460000');
  assert.equal(whatsappPayload({ phone: '+92 0300 0000000' }).payload, 'https://wa.me/923000000000');
  assert.equal(normalisePhone('+92 300 0000000').warning, undefined);
});

test('whatsapp, call and sms links', () => {
  assert.equal(whatsappPayload({ phone: '0300 0000000' }).payload, 'https://wa.me/923000000000');
  assert.equal(
    whatsappPayload({ phone: '0300 0000000', message: 'Salam! Order #12 & more' }).payload,
    'https://wa.me/923000000000?text=Salam!%20Order%20%2312%20%26%20more',
  );
  assert.equal(whatsappPayload({ phone: 'abc' }).payload, '');
  assert.equal(phonePayload({ phone: '0300 0000000' }).payload, 'tel:+923000000000');
  assert.equal(smsPayload({ phone: '03000000000', message: 'Hi' }).payload, 'SMSTO:+923000000000:Hi');
});

test('email link', () => {
  assert.equal(emailPayload({ to: 'hello@example.com' }).payload, 'mailto:hello@example.com');
  assert.equal(
    emailPayload({ to: 'hello@example.com', subject: 'Quote?', body: 'Line 1\nLine 2' }).payload,
    'mailto:hello@example.com?subject=Quote%3F&body=Line%201%0ALine%202',
  );
  assert.equal(emailPayload({ to: 'not-an-email' }).errors.length, 1);
});

test('email address characters cannot break the mailto link', () => {
  const { payload } = emailPayload({ to: 'r&d?team%1#x@example.com', subject: 'Hi' });
  assert.equal(payload, 'mailto:r%26d%3Fteam%251%23x@example.com?subject=Hi');
  const link = new URL(payload);
  assert.equal(decodeURIComponent(link.pathname), 'r&d?team%1#x@example.com');
  assert.equal(link.searchParams.get('subject'), 'Hi');
  // Plus addressing stays readable.
  assert.equal(emailPayload({ to: 'orders+karachi@example.com' }).payload, 'mailto:orders+karachi@example.com');
  // A pasted link tail is not part of a domain.
  assert.equal(emailPayload({ to: 'hello@example.com?subject=Hi' }).errors.length, 1);
});

test('vCard 3.0 contact', () => {
  const r = vcardPayload({
    firstName: 'Asim', lastName: 'Saleem', org: 'Studio, Karachi', title: 'Developer',
    mobile: '0300 0000000', email: 'hello@example.com', website: 'example.com',
    street: 'Block 5; Clifton', city: 'Karachi', region: 'Sindh', postcode: '75600', country: 'Pakistan',
    note: 'Line one\nLine two',
  });
  assert.deepEqual(r.errors, []);
  assert.equal(r.payload, [
    'BEGIN:VCARD', 'VERSION:3.0', 'N:Saleem;Asim;;;', 'FN:Asim Saleem', 'ORG:Studio\\, Karachi', 'TITLE:Developer',
    'TEL;TYPE=CELL:+923000000000', 'EMAIL;TYPE=INTERNET:hello@example.com', 'URL:https://example.com',
    'ADR;TYPE=WORK:;;Block 5\\; Clifton;Karachi;Sindh;75600;Pakistan', 'NOTE:Line one\\nLine two', 'END:VCARD',
  ].join('\r\n'));
});

test('vCard checks and escaping', () => {
  assert.equal(vcardPayload({}).errors.length, 1);
  assert.match(vcardPayload({ org: 'Shop' }).payload, /FN:Shop/);
  assert.equal(vcardPayload({ firstName: 'A', email: 'bad' }).errors.length, 1);
  assert.equal(vcardPayload({ firstName: 'A', phone: 'x' }).errors[0].startsWith('Work phone'), true);
  assert.equal(escapeVcard('a\\b,c;d\r\ne'), 'a\\\\b\\,c\\;d\\ne');
  assert.equal(vcardPayload({ firstName: 'A', note: 'x'.repeat(700) }).warnings.length, 1);
});

test('UPI-style payment link', () => {
  assert.equal(
    upiPayload({ address: 'shop@okbank', name: 'Chai Shop', amount: '150', note: 'Order 7' }).payload,
    'upi://pay?pa=shop@okbank&pn=Chai%20Shop&am=150.00&cu=INR&tn=Order%207',
  );
  assert.equal(upiPayload({ address: 'a.b@bank', currency: 'usd' }).payload, 'upi://pay?pa=a.b@bank&cu=USD');
  assert.equal(upiPayload({ address: 'nobank' }).errors.length, 1);
  assert.equal(upiPayload({ address: 'shop@bank', amount: '-5' }).errors.length, 1);
  assert.equal(upiPayload({ address: 'shop@bank', currency: 'RUPEE' }).errors.length, 1);
});

test('amounts', () => {
  assert.deepEqual(parseAmount('1,250'), { amount: '1250.00', error: null });
  assert.deepEqual(parseAmount('99.5'), { amount: '99.50', error: null });
  assert.deepEqual(parseAmount(''), { amount: '', error: null });
  assert.ok(parseAmount('1.234').error);
  assert.ok(parseAmount('0').error);
  assert.ok(parseAmount('ten').error);
  assert.equal(formatMoney('1250000.00'), '1,250,000.00');
  assert.equal(formatMoney('999.50'), '999.50');
});

test('IBAN validation', () => {
  assert.deepEqual(validateIban('PK36 SCBL 0000 0011 2345 6702'), { valid: true, iban: 'PK36SCBL0000001123456702', error: null });
  assert.equal(validateIban('GB82 WEST 1234 5698 7654 32').valid, true);
  assert.equal(validateIban('pk36scbl0000001123456702').valid, true);
  assert.match(validateIban('PK36SCBL0000001123456703').error, /check digits/);
  assert.match(validateIban('PK36SCBL000000112345670').error, /24 characters/);
  assert.match(validateIban('PK3612340000001123456702').error, /4-letter bank code/);
  assert.match(validateIban('').error, /Enter/);
  assert.match(validateIban('36PK').error, /country code/);
  assert.equal(formatIban('PK36SCBL0000001123456702'), 'PK36 SCBL 0000 0011 2345 6702');
  assert.equal(compactIban(' pk36-scbl '), 'PK36SCBL');
  assert.equal(ibanMod97('PK36SCBL0000001123456702'), 1);
});

test('bank details text', () => {
  const r = bankPayload({ title: 'Asim Saleem', bank: 'Example Bank', iban: 'pk36scbl0000001123456702', amount: '25000', reference: 'INV-1023' });
  assert.deepEqual(r.errors, []);
  assert.equal(r.payload, [
    'Account title: Asim Saleem', 'Bank: Example Bank', 'IBAN: PK36 SCBL 0000 0011 2345 6702',
    'Amount: PKR 25,000.00', 'Reference: INV-1023',
  ].join('\n'));
  assert.equal(r.warnings.length, 1);
  assert.equal(bankPayload({ title: 'X' }).errors.length, 1);
  assert.equal(bankPayload({ title: 'X', iban: 'PK00' }).errors.length, 1);
  assert.match(bankPayload({ title: 'X', account: '0123456789' }).payload, /Account number: 0123456789/);
});

test('location', () => {
  assert.equal(geoPayload({ latitude: '24.8607', longitude: '67.0011' }).payload, 'geo:24.8607,67.0011');
  assert.equal(geoPayload({ latitude: '0.0000001', longitude: '-0.00000005' }).payload, 'geo:0.0000001,-0.00000005');
  assert.equal(geoPayload({ latitude: '91', longitude: '0' }).errors.length, 1);
  assert.equal(geoPayload({ latitude: '', longitude: '' }).errors.length, 2);
});

test('preset registry', () => {
  assert.ok(Object.keys(PRESETS).length >= 10);
  for (const [key, p] of Object.entries(PRESETS)) {
    assert.equal(typeof p.label, 'string', key);
    const r = buildPayload(key, {});
    assert.ok(Array.isArray(r.errors) && Array.isArray(r.warnings));
  }
  assert.equal(buildPayload('nope', {}).errors.length, 1);
});
