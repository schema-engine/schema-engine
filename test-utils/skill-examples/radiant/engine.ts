import { createFormEngine } from '@schema-engine/forms';
import { starsFieldRegistration } from './stars-field';
import { textFieldRegistration } from './text-field';

export const engine = createFormEngine({ elements: [textFieldRegistration, starsFieldRegistration] });
