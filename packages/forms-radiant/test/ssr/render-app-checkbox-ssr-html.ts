import { renderToString } from '@ecopages/jsx/server';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { appCheckboxForm } from '../support/app-checkbox-controls';

await import('@/components/form-instance.script');

export const renderAppCheckboxSsrHtml = (readOnly: boolean): string =>
	withRadiantServerCustomElementRenderBridge(() => renderToString(appCheckboxForm(readOnly), { mode: 'hydrate' }));
