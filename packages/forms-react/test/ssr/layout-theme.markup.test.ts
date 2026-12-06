import { builtInAxes, createLayoutTheme, defineAxis } from '@schema-engine/layout';
import { describe, expect, test } from 'vitest';
import { expectOneThemeOneStylesheet, expectSharedLayoutTheme } from '../../../../test-utils/ssr-grid-acceptance';
import { renderSsrFormsOnOnePage } from './render-form-ssr-html';
import { createSsrAcceptanceEngine } from './ssr-fixture';

const axis = (name: string, ...values: string[]) =>
	defineAxis({
		$type: name,
		metadata: { name },
		default: values[0] ?? 'a',
		values: Object.fromEntries(values.map((value) => [value, {}])),
	});
const tone = defineAxis({
	$type: 'tone',
	metadata: { name: 'Tone' },
	default: 'neutral',
	values: { neutral: {}, brand: { '--se-tone-accent': '#f60' } },
});

describe('the layout theme in React markup', () => {
	test('a form carries one data-se-theme and one stylesheet for the grid and the appearance rules', () => {
		const engine = createSsrAcceptanceEngine({
			grid: { minColumnWidth: '12rem' },
			appearance: [...builtInAxes, tone],
		});
		const html = renderSsrFormsOnOnePage([engine]);

		expectOneThemeOneStylesheet(html, engine.getLayout());
		expect(html).toContain('--se-tone-accent:#f60');
	});

	test('two engines on one compiled theme carry the same data-se-theme and the same stylesheet in each form', () => {
		const theme = createLayoutTheme({ appearance: [...builtInAxes, tone] });
		const first = createSsrAcceptanceEngine(theme);
		const second = createSsrAcceptanceEngine(theme);
		const page = renderSsrFormsOnOnePage([first, second]);

		expect(first.getLayout()).toBe(second.getLayout());
		expectSharedLayoutTheme(page, theme);
	});

	test('engines on different themes keep separate ids and stylesheets', () => {
		const first = createSsrAcceptanceEngine({ appearance: [...builtInAxes, axis('tone', 'a', 'x')] });
		const second = createSsrAcceptanceEngine({ appearance: [...builtInAxes, axis('tone', 'b', 'x')] });
		const page = renderSsrFormsOnOnePage([first, second]);

		expect(first.getLayout().id).not.toBe(second.getLayout().id);
		expect(page).toContain(`data-se-theme="${first.getLayout().id}"`);
		expect(page).toContain(`data-se-theme="${second.getLayout().id}"`);
		expect(page).toContain(`data-se-theme-css="${first.getLayout().id}"`);
		expect(page).toContain(`data-se-theme-css="${second.getLayout().id}"`);
		expect(page).toContain(first.getLayout().css);
		expect(page).toContain(second.getLayout().css);
	});

	test('forms with themeStyle false render no stylesheet and keep the theme id', () => {
		const engine = createSsrAcceptanceEngine({ appearance: [...builtInAxes, tone] });
		const page = renderSsrFormsOnOnePage([engine, engine], false);

		expect(page).not.toContain('data-se-theme-css');
		expect(page).not.toContain('<style');
		expect(page).toContain(`data-se-theme="${engine.getLayout().id}"`);
	});
});
