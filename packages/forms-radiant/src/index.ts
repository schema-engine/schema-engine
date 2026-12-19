/**
 * @schema-engine/forms-radiant
 * Radiant/JSX components and bindings for the form engine
 */

import './styles/hosts.css';

/**
 * Registers the form hosts (`se-form-renderer`, `se-form-instance`, `se-form-step`, `se-constraint`, `se-field`, `se-bound`) when the package root loads.
 *
 * @remarks
 * Only `FormRenderer` reaches these modules. A page rendered on the server binds its engine on the client and never
 * names `FormRenderer` there, so without these imports a bundler that drops unused re-exports would leave the
 * server-rendered hosts undefined. The module that builds that engine must import this root at runtime (the
 * engine comes from `@schema-engine/forms`, and `/registrations` and `/registrations/lazy` load no host).
 * `package.json` lists these modules in `sideEffects`.
 */
import './components/internals/form-renderer.script.js';
import './components/form-instance.script.js';
import './components/form-step.js';
import './components/internals/constraint-element.js';
import './elements/form-field.js';
import './components/internals/bound-element.js';

export * from './components/index.js';
export * from './adapters/index.js';
export * from './recipes/index.js';
export { schemaFormRegistrations } from './registrations/index.js';
