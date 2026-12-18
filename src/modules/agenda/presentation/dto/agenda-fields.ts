import {
  DATE_PATTERN,
  TIME_PATTERN,
} from '../../../../common/time/clinic-time';

export const DATE_RULE = {
  pattern: DATE_PATTERN,
  message: 'La fecha debe tener el formato AAAA-MM-DD',
};
export const TIME_RULE = {
  pattern: TIME_PATTERN,
  message: 'La hora debe tener el formato HH:mm',
};
