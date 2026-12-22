import { renderEarlyChoicesSsrHtml } from './render-early-choices-ssr-html';
import { renderEarlyChangesSsrHtml } from './render-early-changes-ssr-html';
import { renderHydrationHtml } from './render-hydration-html';
import { refusedErrors, renderServerErrorsHtml } from './render-server-errors-ssr-html';
import { AUTHORED_ERROR } from './server-errors-engine';
import type { TestProject } from 'vitest/node';
import {
	getSsrAcceptanceEngine,
	renderSsrAreasAcceptanceHtml,
	renderSsrContainerAcceptanceHtml,
	renderSsrLayoutAcceptanceHtml,
	renderSsrSteppedAcceptanceHtml,
	renderSsrWidthsAcceptanceHtml,
} from './render-form-ssr-html';
import { renderNestedThemeGuestHtml, renderReenteredThemeHtml } from './render-nested-theme-ssr-html';
import { renderSsrNestedContainerHtml, renderSsrNestedWidthsAcceptanceHtml } from './render-nested-widths-ssr-html';
import { renderSsrSubgridHtml } from './render-subgrid-ssr-html';
import { SSR_SUBGRID_VARIANTS } from '../../../../test-utils/ssr-grid-fixtures';
import { renderArrayObjectDefaultsHtml, renderArraySsrAcceptanceHtml } from './render-form-array-ssr-html';
import { renderBoundHydrationHtml } from './render-bound-props-hydration-html';
import { renderBoundDefaultHtml } from './render-bound-default-ssr-html';
import { renderChoiceSsrHtml, renderOrphanSsrHtml, renderSliderSsrHtml } from './render-choice-ssr-html';
import { renderMultipleChoiceSsrHtml } from './render-multiple-choice-ssr-html';
import { renderStartValuesSsrHtml, renderTextareaBreaksHtml, typedStartValues } from './render-start-values-ssr-html';
import { renderControlValuesSsrHtml } from './render-control-values-ssr-html';
import { germanMessages } from './messages-fixture';
import { renderMessagesSsrHtml } from './render-messages-ssr-html';
import { renderRequiredTextSsrHtml } from './render-required-text-ssr-html';
import { renderControlFieldSsrHtml } from './render-control-field-ssr-html';
import { renderAppCheckboxSsrHtml } from './render-app-checkbox-ssr-html';
import { renderStagedSsrHtml } from './render-staged-ssr-html';
import { renderHiddenContainerSsrHtml } from './render-hidden-container-ssr-html';
import { renderDisabledArraySsrHtml } from './render-disabled-array-ssr-html';
import { renderArrayOfArraysSsrHtml } from './render-array-of-arrays-ssr-html';
import { renderSkippedStepSsrHtml } from './render-skipped-step-ssr-html';
import { renderRosterSsrHtml } from './render-roster-ssr-html';
import { renderStaticStateSsrHtml } from './render-static-state-ssr-html';

declare module 'vitest' {
	interface ProvidedContext {
		ssrLayoutHtml: string;
		ssrWidthsHtml: string;
		ssrAreasHtml: string;
		ssrSteppedHtml: string;
		ssrContainerHtml: string;
		ssrContainerTheme: { id: string; css: string };
		ssrNestedWidthsHtml: string;
		ssrNestedContainerTemplateHtml: string;
		ssrNestedContainerPlacementHtml: string;
		ssrNestedContainerTheme: { id: string; css: string };
		/** Server markup of each subgrid acceptance variant, by name. */
		ssrSubgridHtml: Record<string, string>;
		ssrHydrationHtml: string;
		ssrServerErrorsHtml: string;
		ssrAuthoredErrorHtml: string;
		ssrLayoutTheme: { id: string; css: string };
		ssrNestedThemeHtml: string;
		ssrNestedThemeAuthorHtml: string;
		ssrNestedThemeFormClassHtml: string;
		ssrNestedThemeUnpickedHtml: string;
		ssrNestedTheme: { id: string; css: string };
		ssrReenteredThemeHtml: string;
		ssrArrayHtml: string;
		ssrMinItemsHtml: string;
		ssrObjectArrayDefaultsHtml: string;
		ssrBoundHtml: string;
		ssrBoundDefaultHtml: string;
		ssrChoiceHtml: string;
		ssrMultipleChoiceHtml: string;
		ssrOrphanHtml: string;
		ssrStartValuesHtml: string;
		ssrTypedStartValuesHtml: string;
		ssrTextareaBreaksHtml: string;
		ssrSliderHtml: string;
		ssrControlValuesHtml: string;
		ssrMessagesHtml: string;
		ssrRequiredTextHtml: string;
		ssrEditableChoicesHtml: string;
		ssrReadOnlyChoicesHtml: string;
		ssrEarlyChangesHtml: string;
		ssrControlFieldHtml: string;
		ssrReadOnlyControlFieldHtml: string;
		ssrLockedControlFieldHtml: string;
		ssrGermanControlFieldHtml: string;
		ssrAppCheckboxHtml: string;
		ssrReadOnlyAppCheckboxHtml: string;
		ssrStagedHtml: string;
		ssrReadOnlyStagedHtml: string;
		ssrStagedBuiltInHtml: string;
		ssrReadOnlyStagedBuiltInHtml: string;
		ssrHiddenContainerHtml: string;
		ssrDisabledArrayHtml: string;
		ssrArrayOfArraysHtml: string;
		ssrSkippedStepHtml: string;
		ssrRosterHtml: string;
		ssrStaticStateHtml: string;
	}
}

/**
 * Renders the SSR acceptance document in Node and hands it to the browser project.
 *
 * @remarks
 * Radiant's server renderer needs `node:async_hooks`, so it cannot run inside
 * the browser test. Rendering here keeps the browser assertions pointed at the
 * renderer's real output instead of markup the test rebuilt itself.
 */
export default function setup(project: TestProject): void {
	const { id, css } = getSsrAcceptanceEngine().getLayout();
	project.provide('ssrHydrationHtml', Buffer.from(renderHydrationHtml()).toString('base64'));
	project.provide('ssrServerErrorsHtml', renderServerErrorsHtml(refusedErrors));
	project.provide('ssrAuthoredErrorHtml', renderServerErrorsHtml(refusedErrors, AUTHORED_ERROR));
	project.provide('ssrLayoutHtml', renderSsrLayoutAcceptanceHtml());
	project.provide('ssrWidthsHtml', renderSsrWidthsAcceptanceHtml());
	project.provide('ssrAreasHtml', renderSsrAreasAcceptanceHtml());
	project.provide('ssrSteppedHtml', renderSsrSteppedAcceptanceHtml());
	const container = renderSsrContainerAcceptanceHtml();
	project.provide('ssrContainerHtml', container.html);
	project.provide('ssrContainerTheme', container.layout);
	project.provide(
		'ssrNestedWidthsHtml',
		renderSsrNestedWidthsAcceptanceHtml().replaceAll('</script>', '<\\/script>'),
	);
	const nestedTemplate = renderSsrNestedContainerHtml('template');
	project.provide('ssrNestedContainerTemplateHtml', nestedTemplate.html.replaceAll('</script>', '<\\/script>'));
	project.provide('ssrNestedContainerTheme', nestedTemplate.layout);
	project.provide(
		'ssrNestedContainerPlacementHtml',
		renderSsrNestedContainerHtml('placement').html.replaceAll('</script>', '<\\/script>'),
	);
	project.provide(
		'ssrSubgridHtml',
		Object.fromEntries(
			SSR_SUBGRID_VARIANTS.map((variant) => [
				variant,
				renderSsrSubgridHtml(variant).replaceAll('</script>', '<\\/script>'),
			]),
		),
	);
	project.provide('ssrLayoutTheme', { id, css });
	const nested = renderNestedThemeGuestHtml();
	project.provide('ssrNestedThemeHtml', nested.html);
	project.provide('ssrNestedThemeAuthorHtml', renderNestedThemeGuestHtml({ authorClass: 'step' }).html);
	project.provide('ssrNestedThemeFormClassHtml', renderNestedThemeGuestHtml({ authorClass: 'form' }).html);
	project.provide('ssrNestedThemeUnpickedHtml', renderNestedThemeGuestHtml({ unpicked: true }).html);
	project.provide('ssrNestedTheme', nested.layout);
	project.provide('ssrReenteredThemeHtml', renderReenteredThemeHtml());
	const arrayHtml = renderArraySsrAcceptanceHtml().replaceAll('</script>', '<\\/script>');
	project.provide('ssrArrayHtml', arrayHtml);
	const minItemsHtml = renderArraySsrAcceptanceHtml({ contacts: [] }).replaceAll('</script>', '<\\/script>');
	project.provide('ssrMinItemsHtml', minItemsHtml);
	project.provide(
		'ssrObjectArrayDefaultsHtml',
		renderArrayObjectDefaultsHtml().replaceAll('</script>', '<\\/script>'),
	);
	project.provide('ssrBoundHtml', renderBoundHydrationHtml());
	project.provide('ssrBoundDefaultHtml', renderBoundDefaultHtml());
	project.provide('ssrChoiceHtml', renderChoiceSsrHtml());
	project.provide('ssrMultipleChoiceHtml', renderMultipleChoiceSsrHtml());
	project.provide('ssrOrphanHtml', renderOrphanSsrHtml());
	project.provide('ssrStartValuesHtml', renderStartValuesSsrHtml());
	project.provide('ssrTypedStartValuesHtml', renderStartValuesSsrHtml({ values: typedStartValues, rowIds: {} }));
	project.provide('ssrTextareaBreaksHtml', renderTextareaBreaksHtml());
	project.provide('ssrSliderHtml', renderSliderSsrHtml());
	project.provide('ssrControlValuesHtml', renderControlValuesSsrHtml());
	project.provide('ssrMessagesHtml', renderMessagesSsrHtml(germanMessages));
	project.provide('ssrRequiredTextHtml', renderRequiredTextSsrHtml(germanMessages));
	project.provide('ssrEarlyChangesHtml', renderEarlyChangesSsrHtml());
	project.provide('ssrEditableChoicesHtml', renderEarlyChoicesSsrHtml(false));
	project.provide('ssrReadOnlyChoicesHtml', renderEarlyChoicesSsrHtml(true));
	project.provide('ssrControlFieldHtml', renderControlFieldSsrHtml());
	project.provide('ssrReadOnlyControlFieldHtml', renderControlFieldSsrHtml({ readOnly: true }));
	project.provide('ssrLockedControlFieldHtml', renderControlFieldSsrHtml({ locked: true }));
	project.provide('ssrGermanControlFieldHtml', renderControlFieldSsrHtml({ messages: germanMessages }));
	project.provide('ssrAppCheckboxHtml', renderAppCheckboxSsrHtml(false));
	project.provide('ssrReadOnlyAppCheckboxHtml', renderAppCheckboxSsrHtml(true));
	project.provide('ssrStagedHtml', renderStagedSsrHtml({ tags: 'own', readOnly: false }));
	project.provide('ssrReadOnlyStagedHtml', renderStagedSsrHtml({ tags: 'own', readOnly: true }));
	project.provide('ssrStagedBuiltInHtml', renderStagedSsrHtml({ tags: 'built-in', readOnly: false }));
	project.provide('ssrReadOnlyStagedBuiltInHtml', renderStagedSsrHtml({ tags: 'built-in', readOnly: true }));
	project.provide('ssrHiddenContainerHtml', renderHiddenContainerSsrHtml().replaceAll('</script>', '<\\/script>'));
	project.provide('ssrDisabledArrayHtml', renderDisabledArraySsrHtml().replaceAll('</script>', '<\\/script>'));
	project.provide('ssrArrayOfArraysHtml', renderArrayOfArraysSsrHtml().replaceAll('</script>', '<\\/script>'));
	project.provide('ssrSkippedStepHtml', renderSkippedStepSsrHtml().replaceAll('</script>', '<\\/script>'));
	project.provide('ssrRosterHtml', renderRosterSsrHtml().replaceAll('</script>', '<\\/script>'));
	project.provide('ssrStaticStateHtml', renderStaticStateSsrHtml().replaceAll('</script>', '<\\/script>'));
}
