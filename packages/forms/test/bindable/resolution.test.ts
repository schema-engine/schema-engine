import { describe, expect, test, vi } from 'vitest';
import * as v from 'valibot';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineDerivation } from '@/derivations/define-derivation';
import { resolveBoundProps } from '@/lib/bound-props';
import { createFormRuntime } from '@/runtime';
import { defineStatic } from '@/types';
import { documentElements, useFreshFormId } from '../derivations/document-engine';
import { projection, yearsToRetirement } from '../derivations/fixtures';
import { figure, uid } from './elements';

const salary = { $type: 'number', name: 'salary' };
const age = { $type: 'number', name: 'age' };

const maybe = defineDerivation({
	$type: 'maybe',
	metadata: { name: 'Maybe' },
	schema: z.strictObject({}),
	input: z.strictObject({ salary: z.number() }),
	output: z.optional(z.strictObject({ x: z.number() })),
	derive: () => undefined,
});

const reference = defineDerivation({
	$type: 'reference-shaped',
	metadata: { name: 'Reference shaped' },
	schema: z.strictObject({}),
	input: z.strictObject({ salary: z.number() }),
	output: z.strictObject({ $from: z.string() }),
	derive: () => ({ $from: 'years-left' }),
});

const list = defineDerivation({
	$type: 'items',
	metadata: { name: 'Items' },
	schema: z.strictObject({}),
	input: z.strictObject({ salary: z.number() }),
	output: z.unknown(),
	derive: ({ inputs }) => [inputs.salary],
});

/** A gauge written with Valibot, whose label is parsed into a number, so the element is not valid input for its own schema. */
const GaugeSchema = v.object({
	$type: v.literal('gauge'),
	id: v.optional(v.string()),
	label: v.pipe(v.string(), v.transform(Number)),
	value: v.optional(v.number(), 0),
});
const gauge = defineStatic({
	$type: 'gauge',
	metadata: { name: 'Gauge', category: 'content' },
	schema: GaugeSchema,
	bindable: ['value'],
	render: ({ value, derived }) => ({ value, derived }),
});

/** A gauge whose other keys parse as they are written, so the element is valid input for its own schema. */
const plainGauge = defineStatic({
	$type: 'plain-gauge',
	metadata: { name: 'Plain gauge', category: 'content' },
	schema: v.object({
		$type: v.literal('plain-gauge'),
		id: v.optional(v.string()),
		label: v.string(),
		value: v.optional(v.number(), 0),
	}),
	bindable: ['value'],
	render: ({ value, derived }) => ({ value, derived }),
});

/** A gauge whose whole element is refused when its value is 13. */
const UnluckySchema = v.pipe(
	v.object({ $type: v.literal('unlucky'), id: v.optional(v.string()), value: v.optional(v.number(), 0) }),
	v.check((element) => element.value !== 13, 'unlucky'),
);
const unlucky = defineStatic({
	$type: 'unlucky',
	metadata: { name: 'Unlucky', category: 'content' },
	schema: UnluckySchema,
	bindable: ['value'],
	render: ({ value }) => value,
});

const thirteen = defineDerivation({
	$type: 'thirteen',
	metadata: { name: 'Thirteen' },
	schema: z.strictObject({}),
	input: z.strictObject({ salary: z.number() }),
	output: z.number(),
	derive: () => 13,
});

let number = 0;
function start(elements: Record<string, unknown>[], extra: unknown[] = [], entries: unknown[] = []) {
	number += 1;
	useFreshFormId();
	const engine = createFormEngine({
		elements: [...documentElements, figure, gauge, plainGauge, unlucky],
		derivations: [yearsToRetirement, projection, maybe, reference, list, thirteen, ...extra] as never,
	});
	const config = engine.validateForm({
		id: `resolution-${number}`,
		derivations: [
			{ $type: 'years-to-retirement', id: 'years-left', retirementAge: 65, inputs: { age: 'age' } },
			{ $type: 'maybe', id: 'maybe', inputs: { salary: 'salary' } },
			{ $type: 'reference-shaped', id: 'reference', inputs: { salary: 'salary' } },
			{ $type: 'items', id: 'items', inputs: { salary: 'salary' } },
			{ $type: 'thirteen', id: 'thirteen', inputs: { salary: 'salary' } },
			...entries,
		],
		steps: [{ id: 'one', title: 'One', elements: [age, salary, ...elements] }],
	});
	const make = () => {
		const runtime = createFormRuntime({
			engine,
			config,
			defaults: { age: 40, salary: 10 },
			host: { focus: vi.fn(), sync: vi.fn() },
		});
		runtime.mount();
		return runtime;
	};
	const elementsOf = config.steps[0]?.elements ?? [];
	return { engine, config, make, element: (index: number) => elementsOf[index + 2] as Record<string, unknown> };
}

type Resolved = Record<string, unknown> & {
	derived: Record<string, { status: string; value?: unknown; issues?: Array<{ type: string }> }>;
};

describe('a bound key of a schema that is not a Zod object', () => {
	test('is an error with outputMismatch and a reason when the whole schema refuses another key, since the member was never checked', () => {
		const { engine, make, element } = start([
			{ $type: 'gauge', id: uid(), label: '3', value: { $from: 'years-left' } },
		]);
		const runtime = make();
		const resolved = resolveBoundProps(engine, element(0), runtime.getDerived) as Resolved;
		expect(resolved.derived.value).toMatchObject({
			status: 'error',
			issues: [{ type: 'outputMismatch', params: { key: 'value', reason: 'unchecked' } }],
		});
		expect(resolved.derived.value?.value).toBeUndefined();
		expect(resolved.value).toBeUndefined();
	});

	test('is ready with a member the schema accepts when the other keys of the element are valid input again', () => {
		const { engine, make, element } = start([
			{ $type: 'plain-gauge', id: uid(), label: '3', value: { $from: 'years-left' } },
		]);
		const runtime = make();
		const resolved = resolveBoundProps(engine, element(0), runtime.getDerived) as Resolved;
		expect(resolved).toMatchObject({ value: 25, derived: { value: { status: 'ready', value: 25 } } });
	});

	test('is an error with outputMismatch when the whole schema refuses the candidate at the root', () => {
		const { engine, make, element } = start([{ $type: 'unlucky', id: uid(), value: { $from: 'thirteen' } }]);
		const runtime = make();
		const resolved = resolveBoundProps(engine, element(0), runtime.getDerived) as Resolved;
		expect(resolved.derived.value).toMatchObject({ status: 'error', issues: [{ type: 'outputMismatch' }] });
		expect(resolved.derived.value?.value).toBeUndefined();
	});
});

describe('a path', () => {
	test('names a member that a ready answer lacks even when the answer is undefined', () => {
		const { engine, make, element } = start([figureOf({ $from: 'maybe', path: 'x' })]);
		const runtime = make();
		expect(runtime.getDerived('maybe')).toMatchObject({ status: 'ready' });
		const resolved = resolveBoundProps(engine, element(0), runtime.getDerived) as Resolved;
		expect(resolved.derived.value).toMatchObject({ status: 'error', issues: [{ type: 'pathMissing' }] });
	});

	test('reads an index of an array and never its length', () => {
		const { engine, make, element } = start([
			figureOf({ $from: 'items', path: '0' }),
			figureOf({ $from: 'items', path: 'length' }),
		]);
		const runtime = make();
		const [first, length] = [0, 1].map(
			(index) => resolveBoundProps(engine, element(index), runtime.getDerived) as Resolved,
		);
		expect(first?.derived.value).toMatchObject({ status: 'ready', value: 10 });
		expect(length?.derived.value).toMatchObject({ status: 'error', issues: [{ type: 'pathMissing' }] });
	});
});

describe('a resolved value', () => {
	test('is checked against the key schema, so an answer shaped like a reference is refused', () => {
		const { engine, make, element } = start([figureOf({ $from: 'reference' })]);
		const runtime = make();
		const resolved = resolveBoundProps(engine, element(0), runtime.getDerived) as Resolved;
		expect(resolved.derived.value).toMatchObject({ status: 'error', issues: [{ type: 'outputMismatch' }] });
		expect(resolved.value).toBe(0);
	});
});

describe('the snapshot of an element read through two runtimes', () => {
	test('is the same object again for the first runtime when its results did not change', () => {
		const { engine, make, element } = start([figureOf({ $from: 'years-left' })]);
		const a = make();
		const b = make();
		const first = resolveBoundProps(engine, element(0), a.getDerived);
		resolveBoundProps(engine, element(0), b.getDerived);
		expect(resolveBoundProps(engine, element(0), a.getDerived)).toBe(first);
	});
});

describe('a registration whose validate reads its own receiver', () => {
	test('still parses, for an element that binds nothing', () => {
		const vendor = vi.fn();
		const strict = {
			$type: 'receiver',
			kind: 'static',
			metadata: { name: 'Receiver', category: 'content' },
			schema: {
				'~standard': {
					version: 1,
					vendor: 'receiver',
					validate(this: { vendor: string }, value: unknown) {
						vendor(this.vendor);
						return { value };
					},
				},
			},
			render: () => null,
		};
		const engine = createFormEngine({
			elements: [...documentElements, strict as never],
			derivations: [projection],
		});
		expect(() =>
			engine.validateForm({
				id: 'receiver',
				derivations: [{ $type: 'projection', id: 'projection', inputs: { salary: 'salary' } }],
				steps: [{ id: 's', title: 'S', elements: [salary, { $type: 'receiver', id: 'r' }] }],
			}),
		).not.toThrow();
		expect(vendor).toHaveBeenCalledWith('receiver');
	});
});

const figureOf = (value: unknown) => ({ $type: 'figure', id: uid(), label: 'x', value });
