import { afterEach, describe, expect, test } from 'vitest';
import { createLayoutTheme } from '@/index';

const frames: HTMLIFrameElement[] = [];

afterEach(() => {
	for (const frame of frames.splice(0)) frame.remove();
});

/** Renders a card of a theme with one pick in a frame and returns the custom properties it computes. */
async function computedSpace(css: string, themeId: string, attributes: string): Promise<string> {
	const frame = document.createElement('iframe');
	frame.srcdoc = `<!doctype html><html><head><style>${css}</style></head><body><div data-se-theme="${themeId}" ${attributes}></div></body></html>`;
	frames.push(frame);
	await new Promise<void>((resolve) => {
		frame.addEventListener('load', () => resolve(), { once: true });
		document.body.append(frame);
	});
	const card = frame.contentDocument?.querySelector('[data-se-theme]');
	if (!card) throw new Error('The card did not render.');
	return getComputedStyle(card).getPropertyValue('--se-space').trim();
}

describe('axis hook values in a browser', () => {
	const theme = createLayoutTheme({ hooks: { size: { compact: { '--se-space-compact': '0.375rem' } } } });

	test('the compact value of the built-in size axis reads the hook the theme set', async () => {
		expect(await computedSpace(theme.css, theme.id, 'data-se-size="compact"')).toBe('0.375rem');
	});

	test('a theme without the hook keeps the neutral value', async () => {
		const plain = createLayoutTheme();
		expect(await computedSpace(plain.css, plain.id, 'data-se-size="compact"')).toBe('1rem');
	});

	test('a hook value that sets the token itself wins over the axis token', async () => {
		const direct = createLayoutTheme({ hooks: { size: { compact: { '--se-space': '0.25rem' } } } });
		expect(await computedSpace(direct.css, direct.id, 'data-se-size="compact"')).toBe('0.25rem');
	});

	test('the hook applies to the elements of its own theme only', async () => {
		const other = createLayoutTheme({ hooks: { size: { compact: { '--se-space-compact': '3rem' } } } });
		const css = `${theme.css}\n${other.css}`;
		expect(await computedSpace(css, theme.id, 'data-se-size="compact"')).toBe('0.375rem');
		expect(await computedSpace(css, other.id, 'data-se-size="compact"')).toBe('3rem');
	});
});
