import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@schema-engine/forms-radiant';

export const engine = createFormEngine({ elements: schemaFormRegistrations });
