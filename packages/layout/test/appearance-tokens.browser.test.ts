import { afterEach, describe, expect, test } from 'vitest';
import { builtInAxes, createLayoutTheme, defineAxis } from '@/index';

const frames: HTMLIFrameElement[] = [];

afterEach(() => {
	for (const frame of frames.splice(0)) frame.remove();
});

/** Renders markup in a frame and returns the `--se-space` the element with id `card` computes. */
async function computedSpaceIn(css: string, body: string): Promise<string> {
	const frame = document.createElement('iframe');
	frame.srcdoc = `<!doctype html><html><head><style>${css}</style></head><body>${body}</body></html>`;
	frames.push(frame);
	await new Promise<void>((resolve) => {
		frame.addEventListener('load', () => resolve(), { once: true });
		document.body.append(frame);
	});
	const card = frame.contentDocument?.getElementById('card');
	if (!card) throw new Error('The card did not render.');
	return getComputedStyle(card).getPropertyValue('--se-space').trim();
}

/** Renders a card of a theme with one pick in a frame and returns the `--se-space` it computes. */
function computedSpace(css: string, themeId: string, attributes: string): Promise<string> {
	return computedSpaceIn(css, `<div id="card" data-se-theme="${themeId}" ${attributes}></div>`);
}

describe('axis token overrides in a browser', () => {
	const theme = createLayoutTheme({ tokens: { size: { compact: { '--se-space': '0.375rem' } } } });

	test('the compact value of the built-in size axis takes the token the theme set', async () => {
		expect(await computedSpace(theme.css, theme.id, 'data-se-size="compact"')).toBe('0.375rem');
	});

	test('a theme without the token override keeps the neutral value', async () => {
		const plain = createLayoutTheme();
		expect(await computedSpace(plain.css, plain.id, 'data-se-size="compact"')).toBe('1rem');
	});

	test('a stock theme nested in a card of the overridden theme keeps its own value', async () => {
		const plain = createLayoutTheme();
		const body = `<div data-se-theme="${theme.id}" data-se-size="compact"><div id="card" data-se-theme="${plain.id}" data-se-size="compact"></div></div>`;
		expect(await computedSpaceIn(`${theme.css}\n${plain.css}`, body)).toBe('1rem');
	});

	test('the token override applies to the elements of its own theme only', async () => {
		const other = createLayoutTheme({ tokens: { size: { compact: { '--se-space': '3rem' } } } });
		const css = `${theme.css}\n${other.css}`;
		expect(await computedSpace(css, theme.id, 'data-se-size="compact"')).toBe('0.375rem');
		expect(await computedSpace(css, other.id, 'data-se-size="compact"')).toBe('3rem');
	});
});

describe('axis token overrides and a nested theme in a browser', () => {
	const tone = defineAxis({
		$type: 'tone',
		metadata: { name: 'Tone' },
		default: 'neutral',
		values: { neutral: {}, brand: { '--se-accent': 'blue' } },
	});
	const appearance = [...builtInAxes, tone];

	/** The `--se-accent` the element with id `card` computes. */
	async function computedAccent(css: string, body: string): Promise<string> {
		const frame = document.createElement('iframe');
		frame.srcdoc = `<!doctype html><html><head><style>${css}</style></head><body>${body}</body></html>`;
		frames.push(frame);
		await new Promise<void>((resolve) => {
			frame.addEventListener('load', () => resolve(), { once: true });
			document.body.append(frame);
		});
		const card = frame.contentDocument?.getElementById('card');
		if (!card) throw new Error('The card did not render.');
		return getComputedStyle(card).getPropertyValue('--se-accent').trim();
	}

	test('a value that declares no token cannot be retuned, so no override can leak into a theme nested inside', () => {
		expect(() =>
			createLayoutTheme({ appearance, tokens: { tone: { neutral: { '--se-accent': '#999' } } } }),
		).toThrowError(/'--se-accent' on 'tone\.neutral' is not a token of 'tone\.neutral'/);
	});

	test('a theme nested inside a card of the overridden theme redeclares the token of the value it picks', async () => {
		const outer = createLayoutTheme({ appearance, tokens: { tone: { brand: { '--se-accent': '#999' } } } });
		const inner = createLayoutTheme({ appearance });
		const body = `<div data-se-theme="${outer.id}" data-se-tone="brand"><div id="card" data-se-theme="${inner.id}" data-se-tone="brand"></div></div>`;
		expect(await computedAccent(`${outer.css}\n${inner.css}`, body)).toBe('blue');
	});
});
