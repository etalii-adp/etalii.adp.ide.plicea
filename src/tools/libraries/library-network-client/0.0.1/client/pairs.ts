/* The forms a body of pairs is sent in. */

import { MESSAGE_FORMS } from '../document';
export const FORMS = MESSAGE_FORMS.map(form => ({
  value: form,
  label: { text: 'Text', hex: 'Hex', base64: 'Base64' }[form],
}));
