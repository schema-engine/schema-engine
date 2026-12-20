import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@schema-engine/forms-radiant';

/** An engine of the built-in elements alone, under the name a served page imports it by. */
export const createBuiltInEngine = () => createFormEngine({ elements: schemaFormRegistrations });
