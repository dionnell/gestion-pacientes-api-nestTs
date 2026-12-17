import { buildPasswordResetEmail } from './password-reset-email';

describe('buildPasswordResetEmail', () => {
  const base = {
    to: 'ana@correo.cl',
    firstName: 'Ana',
    link: 'https://app.cl/reset-password#token=abc',
    ttlMinutes: 30,
  };

  it('incluye el enlace y la vigencia, sin datos clínicos', () => {
    const message = buildPasswordResetEmail(base);

    expect(message.to).toBe('ana@correo.cl');
    expect(message.text).toContain(base.link);
    expect(message.text).toContain('30 minutos');
    expect(message.html).toContain(`href="${base.link}"`);
  });

  it('escapa el HTML del nombre y del enlace', () => {
    const message = buildPasswordResetEmail({
      ...base,
      firstName: '<script>alert(1)</script>',
      link: 'https://app.cl/?a="b"&c=<d>',
    });

    expect(message.html).not.toContain('<script>');
    expect(message.html).toContain('&lt;script&gt;');
    expect(message.html).toContain('&quot;b&quot;&amp;c=&lt;d&gt;');
  });
});
