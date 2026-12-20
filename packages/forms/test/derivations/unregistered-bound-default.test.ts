import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { documentElements } from './document-engine';

const form = (element: Record<string, unknown>) => ({
	id: 'unregistered-bound-default',
	steps: [{ id: 'one', title: 'One', elements: [{ $type: 'input', name: 'before' }, element] }],
});

describe('a defaultValue reference on an engine with no derivation registered', () => {
	const engine = createFormEngine({ elements: documentElements });

	test('is refused at its $from, with how to register one', () => {
		const result = engine.safeValidateForm(
			form({ $type: 'number', name: 'years', defaultValue: { $from: 'years-left' } }),
		);
		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues).toEqual([
			expect.objectContaining({
				path: ['steps', 0, 'elements', 1, 'defaultValue', '$from'],
				code: 'forms/unknown-derivation',
				params: { id: 'years-left' },
				message: expect.stringContaining('createFormEngine({ derivations: [...] })'),
			}),
		]);
	});

	test('is refused inside a group too', () => {
		const result = engine.safeValidateForm(
			form({
				$type: 'fieldset',
				name: 'group',
				elements: [{ $type: 'number', name: 'years', defaultValue: { $from: 'years-left', path: 'x' } }],
			}),
		);
		expect(result.success).toBe(false);
	});

	test('leaves a literal default alone', () => {
		expect(engine.safeValidateForm(form({ $type: 'number', name: 'years', defaultValue: 4 })).success).toBe(true);
	});
});

describe('a defaultValue reference on a standalone element of an engine with no derivation registered', () => {
	const engine = createFormEngine({ elements: documentElements });

	test('is refused as in a form, at its $from relative to the element', () => {
		expect(() =>
			engine.validateElement({ $type: 'number', name: 'years', defaultValue: { $from: 'years-left' } }),
		).toThrowError(
			expect.objectContaining({
				issues: [
					expect.objectContaining({
						path: ['defaultValue', '$from'],
						code: 'forms/unknown-derivation',
						params: { id: 'years-left' },
					}),
				],
			}),
		);
	});

	test('is refused inside a group, at the path of the nested element', () => {
		expect(() =>
			engine.validateElement({
				$type: 'fieldSet',
				name: 'group',
				elements: [{ $type: 'number', name: 'years', defaultValue: { $from: 'years-left' } }],
			}),
		).toThrowError(
			expect.objectContaining({
				issues: [expect.objectContaining({ path: ['elements', 0, 'defaultValue', '$from'] })],
			}),
		);
	});

	test('leaves a literal default alone', () => {
		expect(() => engine.validateElement({ $type: 'number', name: 'years', defaultValue: 4 })).not.toThrow();
	});
});
