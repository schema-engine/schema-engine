import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { validateFieldValue } from '@/engine/value-validation';
import { createDebounceScope } from '@/lib/debounce';
import { InputElementContract } from '@/default-elements';
import { createFormStateContainer } from '@/state-container/create-form-state-container';

const engine = createFormEngine({ elements: [{ ...InputElementContract, render: () => null }] });

/** A form of one `input` named `name` with `rules`, as `validateForm` returns it. */
const formWith = (rules: unknown[]) =>
	engine.validateForm({
		id: 'f',
		steps: [{ id: 's', title: 'S', elements: [{ $type: 'input', name: 'name', rules }] }],
	});

/** The rule types a value fails, checked on its own and by a container submit, which must agree. */
async function failures(rules: unknown[], value: string) {
	const config = formWith(rules);
	const field = await validateFieldValue({
		element: config.steps[0]!.elements[0]!,
		value,
		values: { name: value },
		fieldPath: 'name',
		registry: engine.validations,
		debounceScope: createDebounceScope(),
	});
	const container = createFormStateContainer({ config, registry: engine.validations });
	container.setValue('name', value);
	const submitted = await container.submit();
	const inContainer = (container.getSnapshot().errors.name?.all ?? []).map(({ type }) => type);
	const onItsOwn = field.issues.map(({ type }) => type);
	expect(inContainer).toEqual(onItsOwn);
	expect(submitted.outcome).toBe(onItsOwn.length === 0 ? 'passed' : 'invalid');
	return onItsOwn;
}

describe('a rule pattern is read in Unicode mode (the u flag)', () => {
	test('\\p{L} in a pattern rule is a letter, not the text "p{L}"', async () => {
		const rules = [{ $type: 'pattern', value: '^\\p{L}+$' }];
		expect(await failures(rules, 'Müller')).toEqual([]);
		expect(await failures(rules, 'p{L}')).toEqual(['pattern']);
	});

	test('. matches an astral character whole', async () => {
		expect(await failures([{ $type: 'pattern', value: '^.$' }], '😀')).toEqual([]);
	});

	test("an email rule's pattern is read in Unicode mode", async () => {
		const rules = [{ $type: 'email', pattern: '^\\p{Ll}' }];
		expect(await failures(rules, 'anna@example.com')).toEqual([]);
		expect(await failures(rules, 'Anna@example.com')).toEqual(['email']);
	});

	test("a url rule's hostname and protocol are read in Unicode mode", async () => {
		const rules = [{ $type: 'url', protocol: '^\\p{Ll}+$', hostname: '^\\p{Ll}+\\.example$' }];
		expect(await failures(rules, 'https://shop.example/')).toEqual([]);
		expect(await failures(rules, 'https://shop.other/')).toEqual(['url']);
	});
});

describe('validateForm refuses a rule pattern that is not a Unicode-mode regular expression', () => {
	const at = (...path: PropertyKey[]) => ['steps', 0, 'elements', 0, 'rules', 0, ...path];
	const issuesOf = (rule: Record<string, unknown>) => {
		const result = engine.safeValidateForm({
			id: 'f',
			steps: [{ id: 's', title: 'S', elements: [{ $type: 'input', name: 'name', rules: [rule] }] }],
		});
		return result.success
			? []
			: result.issues.map(({ path, code, params, message }) => ({ path, code, params, message }));
	};
	const refused = (key: string, pattern: string) => [
		{
			path: at(key),
			code: 'forms/invalid-pattern',
			params: { pattern },
			message: expect.stringContaining('Unicode mode (the u flag)'),
		},
	];

	test.each([
		['an identity escape outside a class', '^\\-+$'],
		['an escaped underscore inside a class', '^[\\_]+$'],
		['an escaped @', '^\\@'],
		['an escaped :', '\\:'],
		['a lone ]', '^a]$'],
		['a lone {', 'a{'],
	])('%s (%s), for each of the four options', (_, source) => {
		expect(issuesOf({ $type: 'pattern', value: source })).toEqual(refused('value', source));
		expect(issuesOf({ $type: 'email', pattern: source })).toEqual(refused('pattern', source));
		expect(issuesOf({ $type: 'url', protocol: source })).toEqual(refused('protocol', source));
		expect(issuesOf({ $type: 'url', hostname: source })).toEqual(refused('hostname', source));
	});

	test.each([
		['an escaped - inside a class', '^[a-z\\-]+$'],
		['an escaped /', '^\\/$'],
		['a Unicode property', '^\\p{L}+$'],
	])('accepts %s (%s)', (_, source) => {
		expect(issuesOf({ $type: 'pattern', value: source })).toEqual([]);
	});
});
