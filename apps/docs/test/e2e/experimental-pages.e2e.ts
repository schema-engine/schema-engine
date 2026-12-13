import { chromium } from 'playwright';
import { expect, inject, test } from 'vitest';
import { docs } from '../../src/docs.config';

const baseUrl = inject('docsBaseUrl');
const experimentalPath = '/docs/forms/agent-tool/';
const stablePath = '/docs/forms/engine/';

const badge = '.docs-badge[data-badge="experimental"]';

async function badgesOn(path: string) {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		await page.goto(`${baseUrl}${path}`, { waitUntil: 'networkidle' });
		return {
			sidebarOwn: await page.locator(`rui-sidebar a[href="${path}"] ${badge}`).count(),
			sidebarOthers: await page.locator(`rui-sidebar a:not([href="${path}"]) ${badge}`).count(),
			sidebarLabels: await page
				.locator(`rui-sidebar a[href="${path}"] ${badge}`)
				.evaluateAll((badges) => badges.map((element) => element.getAttribute('aria-label'))),
			article: await page.locator(`.docs-layout__badges ${badge}`).allTextContents(),
		};
	} finally {
		await browser.close();
	}
}

test('a page with badge experimental shows the flask beside its sidebar link and its label above the article', async () => {
	const badges = await badgesOn(experimentalPath);

	expect(badges.sidebarOwn).toBe(1);
	expect(badges.sidebarLabels).toEqual(['Experimental']);
	expect(badges.article.map((text) => text.trim())).toEqual(['Experimental']);
});

test('a page without it shows no badge above its article, and its sidebar link has none', async () => {
	const badges = await badgesOn(stablePath);

	expect(badges.sidebarOwn).toBe(0);
	expect(badges.article).toEqual([]);
	expect(badges.sidebarOthers).toBeGreaterThan(0);
});

test('llms.txt notes the experimental page and no stable one', async () => {
	const lines = (await (await fetch(`${baseUrl}/llms.txt`)).text()).split('\n');

	expect(lines.find((line) => line.includes('/docs/forms/agent-tool.md'))).toMatch(/^- \[[^\]]+ \(Experimental\)\]/);
	expect(lines.find((line) => line.includes('/docs/forms/engine.md'))).not.toMatch(/experimental/i);
});

test('llms.txt lists the sections in sidebar order, after the reading notes and before the agent skill', async () => {
	const index = await (await fetch(`${baseUrl}/llms.txt`)).text();
	const sections = [...index.matchAll(/^## (.+)$/gm)].map((match) => match[1]!);

	expect(sections).toEqual([
		'How to read the docs',
		...Object.values(docs.sections).map((section) => section.title),
		'Agent skill',
	]);
});
