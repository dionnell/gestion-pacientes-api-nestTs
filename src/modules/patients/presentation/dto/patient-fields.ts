/** Un campo de texto vacío ("") significa "sin dato": se convierte en null. */
export const emptyToNull = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export const BIRTH_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const PHONE_PATTERN = /^[+\d][\d\s()-]{5,29}$/;
