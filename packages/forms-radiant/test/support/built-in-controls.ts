import { createRadiantFormEngine, schemaFormRegistrations } from '@schema-engine/forms-radiant';

/** An engine of the built-in elements alone, under the name a served page imports it by. */
export const createBuiltInEngine = () => createRadiantFormEngine({ elements: schemaFormRegistrations });
