import { createFormEngine } from '@/engine/create-form-engine';
import {
	ArrayElementContract,
	CheckboxElementContract,
	FieldSetContract,
	InputElementContract,
	NumberElementContract,
	SelectElementContract,
} from '@/default-elements';
import { insuredSum, projection, yearsToRetirement } from './fixtures';

/** The default fields a document of the derivation tests uses, with no rendering. */
export const documentElements = [
	InputElementContract,
	CheckboxElementContract,
	NumberElementContract,
	SelectElementContract,
	ArrayElementContract,
	FieldSetContract,
].map((contract) => ({ ...contract, render: () => null }));

/** An engine with the default fields and the three fixture derivations, for documents that declare `derivations`. */
export const engine = createFormEngine({
	elements: documentElements,
	derivations: [yearsToRetirement, insuredSum, projection],
});

export const age = { $type: 'number', name: 'age', label: 'Age' };
export const salary = { $type: 'number', name: 'salary', label: 'Salary' };

export const yearsLeft = {
	$type: 'years-to-retirement',
	id: 'years-left',
	retirementAge: 65,
	inputs: { age: 'age' },
};

let formNumber = 0;
let currentId = 'pension-0';

/** Gives the forms built next an id of their own, since a warning is logged once per form id. */
export const useFreshFormId = (): void => {
	formNumber += 1;
	currentId = `pension-${formNumber}`;
};

/** A form with a step of `elements`, and the given `derivations`. */
export const form = (
	derivations: unknown,
	elements: unknown[] = [age, salary],
	extra: Record<string, unknown> = {},
) => ({
	id: currentId,
	...(derivations === undefined ? {} : { derivations }),
	steps: [{ id: 'quote', title: 'Quote', elements }],
	...extra,
});

export const issuesOf = (config: unknown, options?: { strict?: boolean }) => {
	const result = engine.safeValidateForm(config, options);
	return result.success ? [] : result.issues;
};
