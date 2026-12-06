import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { schemaFormRecipeRegistrations } from '@/components/schema-engine/forms/recipes/registrations';
import '@/components/schema-engine/forms/recipes/recipes.css';

const engine = createFormEngine({ recipes: [...schemaFormRecipeRegistrations] });

function renderForm(config: Record<string, unknown>) {
	const validated = engine.defineForm({
		id: 'recipe-blocks',
		steps: [
			{ id: 'one', title: 'One', elements: [] },
			{ id: 'two', title: 'Two', elements: [] },
			{ id: 'three', title: 'Three', elements: [] },
		],
		...config,
	} as Parameters<typeof engine.defineForm>[0]);
	return render(<FormRenderer config={validated} engine={engine} />);
}

describe('recipe blocks honour the slot config the spec accepts', () => {
	test('the actions step counter is localizable', async () => {
		renderForm({
			view: { $type: 'wizard', actions: { labels: { stepCounter: 'Schritt {current} von {total}' } } },
		});
		expect(screen.getByText('Schritt 1 von 3')).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Next' }));

		expect(screen.getByText('Schritt 2 von 3')).toBeInTheDocument();
		expect(screen.queryByText(/^Step \d of/)).toBeNull();
	});

	test('the actions step counter keeps its English default', () => {
		renderForm({ view: { $type: 'wizard' } });

		expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
	});

	test('showPercentage false hides only the percentage', () => {
		renderForm({ view: { $type: 'card-wizard', progress: { showPercentage: false } } });

		expect(screen.getByText('Progress')).toBeInTheDocument();
		expect(screen.queryByText('33%')).toBeNull();
		expect(screen.getByRole('progressbar')).toBeInTheDocument();
	});

	test('showPercentage true shows the percentage', () => {
		renderForm({ view: { $type: 'card-wizard' } });

		expect(screen.getByText('33%')).toBeInTheDocument();
	});

	test('the progress fill takes its width from a custom property, not an inline width', () => {
		renderForm({ view: { $type: 'card-wizard' } });

		const fill = screen.getByRole('progressbar').firstElementChild as HTMLElement;
		expect(fill.style.width).toBe('');
		expect(fill.style.getPropertyValue('--se-progress')).toBe('33%');
		expect(fill.getBoundingClientRect().width).toBeCloseTo(
			(screen.getByRole('progressbar').getBoundingClientRect().width * 33) / 100,
			0,
		);
	});

	test('the card header is centered', () => {
		renderForm({ view: { $type: 'card' }, steps: [{ id: 'one', title: 'One', elements: [] }] });

		expect(screen.getByRole('banner')).toHaveAttribute('data-align', 'center');
		expect(getComputedStyle(screen.getByRole('banner')).textAlign).toBe('center');
	});

	test('a split-screen-wizard shows the form title once when its steps have no title', () => {
		renderForm({
			title: 'Sign up',
			view: { $type: 'split-screen-wizard' },
			steps: [
				{ id: 'one', title: '', elements: [] },
				{ id: 'two', title: '', elements: [] },
			],
		});

		expect(screen.getAllByText('Sign up')).toHaveLength(1);
	});

	test('a split-screen-wizard shows the form title in the panel and the step title in the header', () => {
		renderForm({ title: 'Sign up', view: { $type: 'split-screen-wizard' } });

		expect(screen.getByRole('complementary')).toHaveTextContent('Sign up');
		expect(screen.getByRole('banner')).toHaveTextContent('One');
		expect(screen.getByRole('banner')).not.toHaveTextContent('Sign up');
	});

	test('showTitle false keeps the title as a visually hidden heading', () => {
		renderForm({
			view: { $type: 'card', header: { showTitle: false } },
			steps: [{ id: 'one', title: 'One', description: 'First step', elements: [] }],
		});

		const title = screen.getByRole('heading', { name: 'One' });
		expect(title).toHaveClass('sr-only');
		expect(screen.getByRole('banner')).toContainElement(title);
		expect(screen.getByText('First step')).not.toHaveClass('sr-only');
	});

	test('a card whose header shows only a hidden title drops its header section', () => {
		const { container } = renderForm({
			view: { $type: 'card', header: { showTitle: false } },
			steps: [{ id: 'one', title: 'One', elements: [] }],
		});

		expect(screen.getByRole('heading', { name: 'One' })).toBeInTheDocument();
		expect(screen.getByRole('banner')).toHaveClass('sr-only');
		expect(getComputedStyle(container.querySelector('.se-card-shell__header')!).display).toBe('contents');
	});

	test('a card keeps its header section while the description is shown', () => {
		const { container } = renderForm({
			view: { $type: 'card', header: { showTitle: false } },
			steps: [{ id: 'one', title: 'One', description: 'First step', elements: [] }],
		});

		expect(screen.getByRole('banner')).not.toHaveClass('sr-only');
		expect(getComputedStyle(container.querySelector('.se-card-shell__header')!).display).not.toBe('contents');
	});

	test('the title is visible by default', () => {
		renderForm({ view: { $type: 'card' }, steps: [{ id: 'one', title: 'One', elements: [] }] });

		expect(screen.getByRole('heading', { name: 'One' })).not.toHaveClass('sr-only');
	});

	test('a single-step split-screen keeps its panel title', () => {
		renderForm({
			title: 'Sign up',
			view: { $type: 'split-screen' },
			steps: [{ id: 'one', title: 'One', elements: [] }],
		});

		expect(screen.getByRole('complementary')).toHaveTextContent('Sign up');
	});
});

describe('recipe progress blocks expose the right semantics', () => {
	test('step indicators expose the current and completed steps', async () => {
		renderForm({ view: { $type: 'wizard' } });
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));

		expect(screen.getByRole('button', { current: 'step' })).toHaveAccessibleName(/Two/);
		expect(screen.getByRole('button', { name: /One/ })).toHaveAccessibleName(/completed/);
		expect(screen.getByRole('button', { name: /Three/ })).not.toHaveAccessibleName(/completed/);
	});

	test('a completed step keeps its number in the name when titles are hidden', async () => {
		renderForm({ view: { $type: 'wizard', progress: { showStepTitles: false } } });
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));

		expect(screen.getByRole('button', { name: 'Step 1, completed' })).toBeInTheDocument();
	});

	test('the completed status is localizable', async () => {
		renderForm({
			view: { $type: 'wizard', progress: { labels: { completed: 'Schritt {current} abgeschlossen' } } },
		});
		await userEvent.click(screen.getByRole('button', { name: 'Next' }));

		expect(screen.getByRole('button', { name: /One/ })).toHaveAccessibleName(/Schritt 1 abgeschlossen/);
	});

	test('an untitled step falls back to a localizable title', () => {
		renderForm({
			view: { $type: 'wizard', progress: { labels: { untitledStep: 'Schritt {current}' } } },
			steps: [
				{ id: 'one', title: '', elements: [] },
				{ id: 'two', title: '', elements: [] },
			],
		});

		expect(screen.getByRole('button', { name: /Schritt 1/ })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: /Schritt 2/ })).toBeInTheDocument();
	});

	test('minimal progress is a labelled progressbar and not a navigation landmark', async () => {
		renderForm({ view: { $type: 'card-wizard' } });
		const bar = screen.getByRole('progressbar', { name: 'Progress' });

		expect(screen.queryByRole('navigation')).toBeNull();
		expect(bar).toHaveAttribute('aria-valuemin', '0');
		expect(bar).toHaveAttribute('aria-valuemax', '100');
		expect(bar).toHaveAttribute('aria-valuenow', '33');
		expect(bar).toHaveAttribute('aria-valuetext', 'Step 1 of 3');

		await userEvent.click(screen.getByRole('button', { name: 'Next' }));

		expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '67');
		expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Step 2 of 3');
	});

	test('the progress bar is named by the localizable visible label', () => {
		renderForm({
			view: { $type: 'card-wizard', progress: { showPercentage: false, labels: { progress: 'Fortschritt' } } },
		});

		expect(screen.getByRole('progressbar', { name: 'Fortschritt' })).toBeInTheDocument();
	});

	test('the progress value text is localizable', () => {
		renderForm({
			view: { $type: 'card-wizard', progress: { labels: { valueText: 'Schritt {current} von {total}' } } },
		});

		expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Schritt 1 von 3');
	});

	test('the visible percentage is hidden from assistive technology', () => {
		renderForm({ view: { $type: 'card-wizard' } });

		expect(screen.getByText('33%')).toHaveAttribute('aria-hidden', 'true');
	});
});
