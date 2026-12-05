import { expect, inject, test } from 'vitest';
import { expect as pwExpect } from '@playwright/test';
import { chromium, type Browser, type Page } from 'playwright';

const baseUrl = inject('docsBaseUrl');
const pagePath = '/docs/examples/live-save';

/** Opens the page and gives the demo of `form` once its form has been rendered, with every error of the page collected. */
async function openDemo(browser: Browser, form: string, problems: string[]): Promise<{ page: Page; log: string }> {
	const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
	page.on('pageerror', (error) => problems.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') problems.push(`console: ${message.text()}`);
	});
	await page.goto(`${baseUrl}${pagePath}`, { waitUntil: 'networkidle' });
	const demo = `[data-live-save="${form}"]`;
	await pwExpect(page.locator(`${demo} form`)).toBeVisible();
	return { page, log: `${demo} [data-log] li` };
}

/** The text and the time of each line of a log, in order. */
const readLog = (page: Page, selector: string) =>
	page
		.locator(selector)
		.evaluateAll((items) =>
			items.map((item) => ({ text: item.textContent ?? '', at: Number((item as HTMLElement).dataset.at) })),
		);

test('the draft form saves once, about 800 ms after the last key', async () => {
	const browser = await chromium.launch();
	const problems: string[] = [];
	try {
		const { page, log } = await openDemo(browser, 'draft', problems);
		await pwExpect(page.locator(log).filter({ hasText: 'GET /api/drafts/autosave_draft answered' })).toHaveCount(1);
		await page
			.locator('[data-live-save="draft"] textarea[name="message"]')
			.pressSequentially('hello', { delay: 80 });

		await pwExpect(page.locator(log).filter({ hasText: 'PUT /api/drafts/autosave_draft answered' })).toHaveCount(1);
		const lines = await readLog(page, log);
		const changes = lines.filter((line) => line.text.includes('form_change message'));
		const saves = lines.filter((line) => line.text.includes('PUT /api/drafts/autosave_draft {'));
		expect(changes).toHaveLength(5);
		expect(saves).toHaveLength(1);
		expect(saves[0]!.text).toContain('"message":"hello"');
		const waited = saves[0]!.at - changes.at(-1)!.at;
		expect(waited).toBeGreaterThanOrEqual(780);
		expect(problems).toEqual([]);
	} finally {
		await browser.close();
	}
});

test('the profile form leaves an invalid email unsent and sends a valid one after its check', async () => {
	const browser = await chromium.launch();
	const problems: string[] = [];
	try {
		const { page, log } = await openDemo(browser, 'profile', problems);
		const demo = page.locator('[data-live-save="profile"]');

		await demo.locator('input[name="email"]').pressSequentially('not-an-email');
		await demo.locator('input[name="name"]').click();
		await pwExpect(page.locator(log).filter({ hasText: 'field_commit email (not valid)' })).toHaveCount(1);

		await demo.locator('input[name="email"]').fill('ada@example.com');
		await demo.locator('input[name="name"]').click();
		await pwExpect(page.locator(log).filter({ hasText: 'field_commit email (valid)' })).toHaveCount(1);
		await pwExpect(
			page.locator(log).filter({ hasText: 'PATCH /api/profile {"email":"ada@example.com"}' }),
		).toHaveCount(1);
		const texts = (await readLog(page, log)).map((line) => line.text);
		expect(texts.filter((line) => line.includes('PATCH /api/profile {'))).toEqual([
			expect.stringContaining('PATCH /api/profile {"email":"ada@example.com"}'),
		]);
		const order = [
			'POST /api/check-email {"value":"ada@example.com"}',
			'field_commit email (valid)',
			'PATCH /api/profile {',
		].map((text) => texts.findIndex((line) => line.includes(text)));
		expect(order).toEqual(order.toSorted((a, b) => a - b));
		expect(order.every((index) => index > -1)).toBe(true);
		expect(problems).toEqual([]);
	} finally {
		await browser.close();
	}
});

test('the signup form saves before the step changes when Next follows the typing at once', async () => {
	const browser = await chromium.launch();
	const problems: string[] = [];
	try {
		const { page, log } = await openDemo(browser, 'signup', problems);
		const demo = page.locator('[data-live-save="signup"]');

		await demo.locator('input[name="name"]').fill('Ada');
		await demo.locator('input[name="email"]').fill('ada@example.com');
		await demo.getByRole('button', { name: 'Next' }).click();
		await pwExpect(demo.locator('textarea[name="bio"]')).toBeVisible();

		const texts = (await readLog(page, log)).map((line) => line.text);
		const saved = texts.findIndex((line) => line.includes('PUT /api/progress {"step":"account"'));
		const left = texts.findIndex((line) => line.includes('step_leave account'));
		const changed = texts.findIndex((line) => line.includes('step_change profile'));
		expect(saved).toBeGreaterThan(-1);
		expect(saved).toBeLessThan(left);
		expect(left).toBeLessThan(changed);
		expect(texts.filter((line) => line.includes('PUT /api/progress'))).toHaveLength(1);
		expect(problems).toEqual([]);
	} finally {
		await browser.close();
	}
});
