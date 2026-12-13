import { repeatedIdentityIssues } from '@schema-engine/registry';
import { containerKindOf } from '../container-kind-of.js';
import { getElementChildren } from '../element-children.js';
import { getElementId, getElementName } from '../field-scope.js';
import { resolveFieldRef } from '../field-ref.js';
import { codedIssue, type FormValidationIssue } from './issues.js';
import { schemaIssuePath } from './schema-issues.js';
import type { ValidateFormOptions } from './options.js';
import type { RetainedElement, RetainedStep } from './parse-elements.js';

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

/**
 * The paths of the named fields outside array rows: what a step constraint may read.
 *
 * @remarks An array itself is such a field, since its value is read as a whole; what is inside its rows is not.
 */
function readablePaths(
	elements: readonly object[],
	elementRegistry: ValidateFormOptions['elements'],
	base = '',
): string[] {
	return elements.flatMap((element) => {
		const name = getElementName(element);
		if (!name) return [];
		const path = base ? `${base}.${name}` : name;
		const children = getElementChildren(element);
		const kind =
			'$type' in element && typeof element.$type === 'string'
				? containerKindOf(elementRegistry.get(element.$type))
				: undefined;
		return kind === 'array' || !children
			? [path]
			: [path, ...readablePaths(children.filter(isObject), elementRegistry, path)];
	});
}

/**
 * The problems of a form's step structure: duplicate ids, and constraints that are not on a step that can be skipped.
 *
 * @remarks
 * A step constraint may read only non-row fields of earlier steps, so the first step has none, the start
 * is deterministic, at least one step is active and the constraints cannot form a cycle.
 */
export function stepStructureIssues(
	steps: readonly RetainedStep[],
	elementRegistry: ValidateFormOptions['elements'],
): FormValidationIssue[] {
	const issues: FormValidationIssue[] = repeatedIdentityIssues(
		steps.map((step, index) => ({ key: step.id, path: ['steps', index, 'id'] })),
		{ label: 'Step id' },
	).map(({ path, message, received }) =>
		codedIssue(schemaIssuePath(path), message, 'forms/duplicate-step-id', { id: received }),
	);
	const earlier = new Set<string>();
	steps.forEach((step, index) => {
		if (index === 0 && step.constraints?.length) {
			issues.push(
				codedIssue(
					['steps', 0, 'constraints'],
					'The first step cannot have constraints: it is always active.',
					'forms/first-step-constraints',
					{},
				),
			);
		} else {
			step.constraints?.forEach((constraint, at) => {
				const path = resolveFieldRef(constraint.field);
				if (!earlier.has(path)) {
					issues.push(
						codedIssue(
							['steps', index, 'constraints', at, 'field'],
							`Step '${step.id}' reads '${constraint.field}', which is not a field of an earlier step outside an array row: a step constraint may read only those.`,
							'forms/step-constraint-source',
							{ step: step.id, field: constraint.field },
						),
					);
				}
			});
		}
		const configs = step.elements.map(({ config }) => config);
		for (const path of readablePaths(configs, elementRegistry)) earlier.add(path);
	});
	return issues;
}

/**
 * The elements whose `id` an earlier one of `elements` or of their children already has: for a form, every step's
 * elements; for one element, that element.
 *
 * @remarks
 * An element's `id` is the base of its control's HTML id (a row child's gets the row's suffix), so two elements with
 * one id would give the document two equal HTML ids. A step id is another namespace (step ids are checked by
 * {@link stepStructureIssues}), so a step and an element may share one.
 */
export function elementIdIssues(elements: readonly RetainedElement[]): FormValidationIssue[] {
	const issues: FormValidationIssue[] = [];
	const seen = new Set<string>();
	const visit = ({ config, path, children }: RetainedElement): void => {
		const id = getElementId(config);
		if (id !== undefined) {
			if (seen.has(id)) {
				issues.push(
					codedIssue(
						[...path, 'id'],
						`Element id '${id}' is a duplicate: element ids must be unique.`,
						'forms/duplicate-element-id',
						{ id },
					),
				);
			}
			seen.add(id);
		}
		children.forEach(visit);
	};
	elements.forEach(visit);
	return issues;
}
