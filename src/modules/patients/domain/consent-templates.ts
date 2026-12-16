/**
 * Textos y versión vigente de cada consentimiento.
 *
 * IMPORTANTE: estos textos son una base genérica. Deben ser revisados por un
 * abogado especialista en datos o salud antes del lanzamiento. Cada vez que
 * cambie un texto, se sube la versión: los pacientes que aceptaron una versión
 * anterior quedan como "desactualizado" y se les vuelve a pedir.
 *
 * La versión la define siempre el servidor; el cliente nunca la envía.
 */
export const CONSENT_TEMPLATES = {
  INFORMED_TREATMENT: {
    version: '1.0',
    title: 'Consentimiento informado de tratamiento',
    text: 'Declaro que he sido informado/a sobre el tratamiento que se me propone, sus objetivos, procedimientos, beneficios esperados y posibles riesgos, y que tuve la oportunidad de hacer preguntas y aclarar mis dudas. Entiendo que mi participación es voluntaria y que puedo retirar mi consentimiento en cualquier momento.',
  },
  DATA_PROCESSING: {
    version: '1.0',
    title: 'Tratamiento de datos personales y de salud',
    text: 'Autorizo el tratamiento de mis datos personales y de salud con la finalidad de gestionar mi atención, mi agenda, mi ficha clínica y el envío de recordatorios e indicaciones. Entiendo que estos datos son confidenciales, que se protegen con medidas de seguridad y que puedo ejercer mis derechos de acceso, rectificación y supresión conforme a la normativa vigente.',
  },
} as const;
