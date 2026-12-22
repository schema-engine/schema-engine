import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import { createDerivedStore } from '@/derivations/derived-store';
import { logger } from '@/lib/logger';
import { globalFetch } from '@/lib/form-fetch';
import { createRegistry } from '@schema-engine/registry';
import type { AnyDerivationRegistration } from '@/derivations/types';
import { yearsToRetirement } from './fixtures';

let warn: MockInstance<typeof logger.warn>;
beforeEach(() => {
	warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
});
afterEach(() => {
	warn.mockRestore();
});

const registry = createRegistry('Derivation', [yearsToRetirement as AnyDerivationRegistration]);
const source = { generation: 0, values: { age: 40 }, participation: { fields: new Map() } };

function store(derivations: Array<{ $type: string; id: string; inputs: Record<string, unknown> }>) {
	return createDerivedStore({
		derivations: derivations as never,
		registry,
		fetch: globalFetch,
		origins: [],
		onChange: vi.fn(),
		read: () => source as never,
		readServer: () => source as never,
		unverified: new Set(),
	});
}

describe('a derivation the form lists that cannot be run', () => {
	test('with a $type nothing registers is error with reason unregistered, no text of its own, and one warning', () => {
		const held = store([{ $type: 'missing', id: 'lost', inputs: { age: 'age' } }]);
		const result = held.get('lost');
		expect(result).toMatchObject({
			status: 'error',
			issues: [{ type: 'derivationFailed', params: { derivation: 'lost', reason: 'unregistered' } }],
		});
		expect(result).not.toHaveProperty('issues.0.message');
		held.get('lost');
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0]?.[0]).toContain("'lost'");
	});

	test('that reads its own result is error, no text of its own, and one warning that says so', () => {
		const held = store([{ $type: 'years-to-retirement', id: 'loop', inputs: { age: { $from: 'loop' } } }]);
		const result = held.get('loop');
		expect(result).toMatchObject({ status: 'error', issues: [{ type: 'upstreamFailed' }] });
		expect(JSON.stringify(result)).not.toContain('message');
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0]?.[0]).toContain('reads its own result');
	});
});

describe('an input that reads the root of the form', () => {
	test('is absent, so a derivation never receives the whole form, hidden fields included', () => {
		const held = store([{ $type: 'years-to-retirement', id: 'years', inputs: { age: '$.' } }]);
		expect(held.get('years')).toEqual({ status: 'idle', reason: 'absent' });
	});
});
