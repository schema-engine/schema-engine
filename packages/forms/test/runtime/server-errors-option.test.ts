import { expect, test, vi } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { InputElementContract } from '@/default-elements';
import { createFormRuntime } from '@/runtime';

const engine = createFormEngine({ elements: [{ ...InputElementContract, render: () => null }] });
const config = engine.validateForm({
	id: 'signup',
	steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'input', id: 'email', name: 'email' }] }],
});
const host = { focus: vi.fn() };

test('a runtime starts with the server errors it is given, which an edit clears', () => {
	const runtime = createFormRuntime({
		engine,
		config,
		host,
		snapshot: { values: { email: 'ada@example.com' }, rowIds: {} },
		serverErrors: { email: { type: 'taken', message: 'That email is taken' } },
	});

	expect(runtime.container.getServerSnapshot().errors.email).toMatchObject({
		type: 'taken',
		message: 'That email is taken',
	});
	runtime.container.setValue('email', 'grace@example.com');
	expect(runtime.container.getSnapshot().errors.email).toBeUndefined();
});

test('a runtime that replaces another ignores serverErrors, as it ignores snapshot', () => {
	const previous = createFormRuntime({ engine, config, host });
	const runtime = createFormRuntime({
		engine,
		config,
		host,
		previous,
		serverErrors: { email: { type: 'taken' } },
	});

	expect(runtime.container.getSnapshot().errors).toEqual({});
});
