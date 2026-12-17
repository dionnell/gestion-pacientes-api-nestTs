import type { EmailMessage } from '../../../common/email/email-sender';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Correo genérico: solo contiene el enlace, nunca datos clínicos. */
export function buildPasswordResetEmail(input: {
  to: string;
  firstName: string;
  link: string;
  ttlMinutes: number;
}): EmailMessage {
  const name = escapeHtml(input.firstName);
  const link = escapeHtml(input.link);

  return {
    to: input.to,
    subject: 'Restablece tu contraseña',
    text: [
      `Hola ${input.firstName},`,
      '',
      'Recibimos una solicitud para restablecer tu contraseña.',
      `Abre este enlace (vale por ${input.ttlMinutes} minutos y se puede usar una sola vez):`,
      input.link,
      '',
      'Si no fuiste tú, ignora este correo: tu contraseña no cambiará.',
    ].join('\n'),
    html: `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:480px;margin:0 auto;color:#1c2b33;line-height:1.5">
  <p>Hola ${name},</p>
  <p>Recibimos una solicitud para restablecer tu contraseña.</p>
  <p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#1f4e5f;color:#ffffff;text-decoration:none;border-radius:6px">Restablecer contraseña</a></p>
  <p style="font-size:14px;color:#5d6f78">El enlace vale por ${input.ttlMinutes} minutos y se puede usar una sola vez. Si el botón no funciona, copia esta dirección en tu navegador:<br>${link}</p>
  <p style="font-size:14px;color:#5d6f78">Si no fuiste tú, ignora este correo: tu contraseña no cambiará.</p>
</div>`,
  };
}
