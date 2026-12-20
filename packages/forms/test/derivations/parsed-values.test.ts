import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation } from '@/derivations/define-derivation';
import { createFormEngine } from '@/engine/create-form-engine';
import type { AnyDerivationRegistration } from '@/derivations/types';
import { logger } from '@/lib/logger';
import { createFormRuntime } from '@/runtime';
import { documentElements, useFreshFormId } from './document-engine';
import { runDerivation } from '@/testing';

let warn: MockInstance<typeof logger.warn>;
beforeEach(() => {
	useFreshFormId();
	warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
});
afterEach(() => {
	warn.mockRestore();
});

let formNumber = 0;
function start(registration: AnyDerivationRegistration, entry: Record<string, unknown>) {
	formNumber += 1;
	const engine = createFormEngine({ elements: documentElements, derivations: [registration] });
	const config = engine.validateForm({
		id: `parsed-${formNumber}`,
		derivations: [{ $type: registration.$type, id: 'held', inputs: { n: 'n' }, ...entry }],
		steps: [{ id: 'one', title: 'One', elements: [{ $type: 'number', name: 'n' }] }],
	});
	const runtime = createFormRuntime({ engine, config, host: { focus: vi.fn(), sync: vi.fn() } });
	runtime.mount();
	return runtime;
}

class Rate {
	constructor(readonly percent: number) {}
	apply(value: number): number {
		return (value * this.percent) / 100;
	}
}

describe('the config a derivation receives', () => {
	const withRate = defineDerivation({
		$type: 'with-rate',
		metadata: { name: 'With rate' },
		schema: z.pipe(
			z.strictObject({ percent: z.number() }),
			z.transform(({ percent }) => new Rate(percent)),
		),
		input: z.strictObject({ n: z.number() }),
		output: z.number(),
		derive: ({ inputs, config }) => config.apply(inputs.n),
	});

	test('is the value its schema parsed, prototype and all, in a form as in runDerivation', () => {
		expect(runDerivation(withRate, { config: { percent: 50 }, inputs: { n: 10 } })).toEqual({
			status: 'ready',
			value: 5,
		});
		const runtime = start(withRate, { percent: 50 });
		runtime.container.setValue('n', 10);
		expect(runtime.getDerived('held')).toEqual({ status: 'ready', value: 5 });
	});
});

describe('the answer of a derivation that holds a cycle', () => {
	const cyclic = defineDerivation({
		$type: 'cyclic',
		metadata: { name: 'Cyclic' },
		schema: z.strictObject({}),
		input: z.strictObject({ n: z.number() }),
		output: z.unknown(),
		derive: ({ inputs }) => {
			const node: Record<string, unknown> = { n: inputs.n };
			node.self = node;
			return node;
		},
	});

	test('is compared without recursing forever, so the next input change still answers', () => {
		const runtime = start(cyclic, {});
		runtime.container.setValue('n', 1);
		expect(runtime.getDerived('held')).toMatchObject({ status: 'ready', value: { n: 1 } });
		runtime.container.setValue('n', 2);
		expect(runtime.getDerived('held')).toMatchObject({ status: 'ready', value: { n: 2 } });
	});

	test('keeps the same result object while its content is the same', () => {
		const runtime = start(cyclic, {});
		runtime.container.setValue('n', 1);
		const first = runtime.getDerived('held');
		runtime.container.setValue('n', 1);
		expect(runtime.getDerived('held')).toBe(first);
	});
});
