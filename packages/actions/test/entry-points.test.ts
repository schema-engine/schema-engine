import { describe, expect, test } from 'vitest';
import * as entry from '../src';

describe('the actions entry', () => {
	test.each(['ActionRegistry', 'ActionRegistryProvider', 'ActionSchemaLookup'])('exports no %s', (name) => {
		expect(entry).not.toHaveProperty(name);
	});

	test('exports the dispatcher, the parser, the debounce schema and delay, the abort check, the id reader and the action helper', () => {
		expect(Object.keys(entry).toSorted()).toEqual([
			'ActionDispatcher',
			'actionIdentities',
			'debounceDelay',
			'debounceSchema',
			'defineAction',
			'isAbortError',
			'parseActions',
		]);
	});
});
