import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@/index';
import { engine } from './document-engine';
import { describeViewCatalog, getAuthoringInstructions } from '@/json-schema';

describe('the view catalog and the authoring instructions of an engine with derivations', () => {
	test('list each derivation by $type, what it computes and the names of its inputs, and the rule on $from', () => {
		const catalog = describeViewCatalog(engine);
		expect(catalog.derivations).toContainEqual({
			$type: 'insured-sum',
			description: 'Insured sum',
			inputs: ['salary', 'years'],
		});
		expect(catalog.derivations).toContainEqual({
			$type: 'years-to-retirement',
			description: 'Retirement age minus age',
			inputs: ['age'],
		});
		expect(catalog.rules.derivedContent).toContain('$from');

		const instructions = getAuthoringInstructions(engine);
		expect(instructions).toContain('## Registered derivations');
		expect(instructions).toContain('### years-to-retirement');
		expect(instructions).toContain('- Inputs: age');
		expect(instructions).toContain('{ $from: id, path? }');
	});

	test('stay as they were for an engine with none', () => {
		const bare = createFormEngine({});
		expect(describeViewCatalog(bare)).not.toHaveProperty('derivations');
		expect(describeViewCatalog(bare).rules).not.toHaveProperty('derivedContent');
		expect(getAuthoringInstructions(bare)).not.toContain('derivations');
	});
});
