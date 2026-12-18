/**
 * Loads the module that defines the hosts of all eight lazy widgets, which `lazySchemaFormRegistrations` shares, so
 * the widgets arrive as one chunk.
 */
export const loadWidgets = () => import('./widgets.js');
