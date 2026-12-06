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

	test('forms under one LayoutThemeStyle share its one stylesheet, which comes before the first form', () => {
		const theme = createLayoutTheme({ appearance: [...builtInAxes, tone] });
		const page = renderSsrFormsOnOnePage([createSsrAcceptanceEngine(theme), createSsrAcceptanceEngine(theme)], {
			scope: theme,
		});

		expect(page.match(/<style\b/g)).toHaveLength(1);
		expect(page.match(/<form\b/g)).toHaveLength(2);
		expect(page.indexOf(`<style data-se-theme-css="${theme.id}">${theme.css}</style>`)).toBe(0);
	});

	test('a form of another theme under a LayoutThemeStyle renders its own stylesheet', () => {
		const theme = createLayoutTheme({ appearance: [...builtInAxes, axis('tone', 'a', 'x')] });
		const other = createSsrAcceptanceEngine({ appearance: [...builtInAxes, axis('tone', 'b', 'x')] });
		const page = renderSsrFormsOnOnePage([createSsrAcceptanceEngine(theme), other], { scope: theme });

		expect(page.match(/<style\b/g)).toHaveLength(2);
		expect(page).toContain(`<style data-se-theme-css="${other.getLayout().id}">${other.getLayout().css}</style>`);
	});

	test('a form with themeStyle false renders no stylesheet', () => {
		const engine = createSsrAcceptanceEngine({ appearance: [...builtInAxes, tone] });
		const page = renderSsrFormsOnOnePage([engine, engine], { themeStyle: false });

		expect(page).not.toContain('<style');
		expect(page).toContain(`data-se-theme="${engine.getLayout().id}"`);
	});
});
