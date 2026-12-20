import type { FormConfig, FormConfigEnvelope, FormTaggedConfig } from '../schemas/form-config.js';
import { formConfigEnvelopeSchema } from '../schemas/form-config.js';
import { actionIdentities } from '@schema-engine/actions';
import { safeParseStandardSchema, type Identity } from '@schema-engine/registry';
import {
	markNormalizedFormConfig,
	getNormalizedFormOwner,
	type NormalizedElementConfig,
	type NormalizedFormConfig,
} from './normalized-form-config.js';
import { isOnePage, stepGrid } from './form-view.js';
import { walkNamedElements } from './field-scope.js';
import { authoredElement } from './bound-default.js';
import { ENGINE_KEY_PREFIX, isReservedPathKey } from './reserved-path-keys.js';
import { getDefaultLayoutTheme } from '@schema-engine/layout';
import { resolveAppearance, withAppearance, type AppearanceScope } from './resolve-appearance.js';
import { fieldPlacementIssues, templateIssues, trackIssues, type PlacedElement } from './validate-form/grid-checks.js';
import {
	codedIssue,
	type FormValidationIssue,
	type FormValidationResult,
	type ParseResult,
	type Path,
} from './validate-form/issues.js';
import type { ValidateFormOptions } from './validate-form/options.js';
import {
	brandElementTree,
	parseElementList,
	parseElementNode,
	placedFromRetained,
	type RetainedElement,
	type RetainedStep,
} from './validate-form/parse-elements.js';
import { ELEMENT_CHILDREN_KEY, getElementChildren, withElementChildren } from './element-children.js';
import { constraintSourceIssues } from './validate-form/constraint-checks.js';
import { parseOwnerActions } from './validate-form/parse-owner-actions.js';
import { indexSourceFields } from './validate-form/source-fields.js';
import { unregisteredBoundDefaults, unregisteredDerivations } from './validate-form/unregistered-derivations.js';
import { supportOf } from '../derivations/support.js';
import { parseView } from './validate-form/parse-view.js';
import { elementIdIssues, stepStructureIssues } from './validate-form/step-checks.js';
import { fromSchemaIssues, unknownFormKeyIssues } from './validate-form/schema-issues.js';
import { FormValidationError } from './validate-form/validation-error.js';

export type { FormConfigView, NormalizedElementConfig, NormalizedFormConfig } from './normalized-form-config.js';
export { DEFAULT_WIZARD_RECIPE, assertFormEngine, getRenderableSteps, isOnePage, stepGrid } from './form-view.js';
export type { FormValidationIssue, FormValidationResult } from './validate-form/issues.js';
export type { ValidateFormOptions } from './validate-form/options.js';
export { FormValidationError } from './validate-form/validation-error.js';

/**
 * Validate a single element against its registration schema, including nested child elements of a container.
 * Use this before rendering a field that is not already part of a {@link NormalizedFormConfig}.
 * The normalized marker is applied only after this element and its children succeed.
 *
 * @remarks
 * On an engine with no derivation registered, a `defaultValue` reference (`{ $from }`) is refused here as it is in a
 * form: `forms/unknown-derivation` (a reference at another bindable key fails the element's own schema). Where derivations are registered, a reference can only be checked against the
 * derivations of the form the element joins, which this does not know: `scope.derivations` lists their ids, and a
 * reference to another id is refused as `forms/unknown-derivation`. Without it a reference passes. With it the other
 * form-level checks of a bound prop run too (`forms/bound-without-key`, `forms/unbindable-key` inside a list's rows), except
 * `forms/derivation-path`, which needs the derivation's answer and so the form that lists it.
 *
 * @throws {FormValidationError} Issue paths are relative to the element, for example `['grid', 'width']`
 * or `['elements', 0, 'rules', 1, '$type']`.
 */
export function validateElementConfig(
	config: unknown,
	options: Pick<ValidateFormOptions, 'elements' | 'checkRule' | 'axes' | 'derivations'>,
	scope: { readonly derivations?: readonly string[] } = {},
): NormalizedElementConfig {
	const parsed = parseElementNode(
		config,
		options.elements,
		options.checkRule,
		[],
		{ axes: options.axes ?? getDefaultLayoutTheme().axes, inherited: {} },
		options.derivations,
	);
	const support = supportOf(options.derivations);
	const source = parsed.retained
		? indexSourceFields([{ id: '', elements: [parsed.retained] }], options.elements)
		: undefined;
	const references = !source
		? []
		: support
			? scope.derivations
				? support.standaloneBoundIssues(source, new Set(scope.derivations), options.elements)
				: []
			: unregisteredBoundDefaults(source, options);
	const issues = [...parsed.issues, ...(parsed.retained ? elementIdIssues([parsed.retained]) : []), ...references];
	if (!parsed.item || issues.length > 0) throw new FormValidationError(issues, config);
	return brandElementTree(parsed.item, options.elements, support);
}

/**
 * Strict validation for a form configuration against the engine's registered recipes and schema.
 * Returns a frozen {@link NormalizedFormConfig}: schema defaults and transforms are kept, the input object is not mutated.
 *
 * @throws {FormValidationError} With the issues found. {@link safeValidateFormConfig} returns them instead.
 */
export function validateFormConfig(config: unknown, options: ValidateFormOptions): NormalizedFormConfig {
	const result = safeValidateFormConfig(config, options);
	if (!result.success) throw new FormValidationError(result.issues, config);
	return result.data;
}

/**
 * Same validation as {@link validateFormConfig}, reported as a result: the normalized form, or the
 * issues found, each with the config path it is about.
 *
 * @remarks
 * A malformed envelope (the form's own shape) stops the deeper checks, so it comes back on its own;
 * once the envelope parses, the issues of every element, action, grid and view are reported together. For one
 * top-level element the order is the registry's issues (its schemas), then forms' own (rules, reserved name, grid,
 * appearance), parent before children, in document order: every node whose own schema passed is checked, and its
 * children are checked whether or not it had an issue.
 * Still throws for a misuse of the API, such as a registration whose Standard Schema is async.
 */
export function safeValidateFormConfig(
	config: unknown,
	options: ValidateFormOptions,
): FormValidationResult<NormalizedFormConfig> {
	const existingOwner = getNormalizedFormOwner(config);
	if (existingOwner) {
		if (existingOwner === options.owner) {
			const issues = options.strict ? strictIssuesOfNormalized(config as FormConfig, options) : [];
			if (issues.length > 0) return { success: false, issues };
			return {
				success: true,
				data: markNormalizedFormConfig(config as FormConfig, options.owner, options.values),
			};
		}
		const formId = typeof config === 'object' && config !== null && 'id' in config ? String(config.id) : 'unknown';
		return {
			success: false,
			issues: [
				codedIssue(
					[],
					`Form '${formId}' was already normalized by a different engine. Pass the original authoring input or JSON to this engine instead.`,
					'forms/foreign-normalized',
					{ formId },
				),
			],
		};
	}

	const parsedEnvelope = parseEnvelope(config);
	if (!parsedEnvelope.ok) return { success: false, issues: parsedEnvelope.issues };
	const envelope = parsedEnvelope.data;

	const issues: FormValidationIssue[] = [];
	const derivationSupport = supportOf(options.derivations);
	const derivations = derivationSupport
		? derivationSupport.parse(envelope.derivations, options)
		: unregisteredDerivations(envelope.derivations, options);
	issues.push(...derivations.issues);
	const axes = options.axes ?? getDefaultLayoutTheme().axes;
	const formScope: AppearanceScope = { axes, inherited: {} };
	const formAppearance = resolveAppearance(envelope.appearance, formScope, { subject: 'The form', path: [] });
	issues.push(...formAppearance.issues);

	const formActionIds = actionIdentities(envelope.actions, ['actions']);
	/**
	 * Whether a trigger runs the actions of every step beside the form's, as the runtime does for a single-step recipe, so the
	 * ids of all steps share one dispatched list. A wizard runs the current step's only.
	 */
	const stepsRunTogether = isOnePage(
		typeof envelope.view?.$type === 'string' ? options.recipes.get(envelope.view.$type) : undefined,
	);
	const earlierStepActionIds: Identity[] = [];
	const placed: PlacedElement[][] = [];
	const retainedSteps: RetainedStep[] = [];
	const steps = envelope.steps.map((step, stepIndex) => {
		const stepPath: Path = ['steps', stepIndex];
		const stepAppearance = resolveAppearance(step.appearance, formAppearance.childScope, {
			subject: 'The step',
			path: stepPath,
		});
		issues.push(...stepAppearance.issues);
		const elements = parseElementList(
			step.elements,
			options.elements,
			options.checkRule,
			stepPath,
			stepAppearance.childScope,
			options.derivations,
		);
		const actions = parseOwnerActions(step.actions, options, stepPath, [...formActionIds, ...earlierStepActionIds]);
		if (stepsRunTogether) earlierStepActionIds.push(...actionIdentities(step.actions, [...stepPath, 'actions']));
		issues.push(...elements.issues, ...actions.issues);
		placed.push(elements.retained.map(placedFromRetained));
		retainedSteps.push({ id: step.id, elements: elements.retained, constraints: step.constraints });
		return {
			...withAppearance(step, stepAppearance.selection),
			elements: elements.items,
			actions: actions.items ?? step.actions,
		};
	});

	issues.push(
		...stepStructureIssues(retainedSteps, options.elements),
		...elementIdIssues(retainedSteps.flatMap((step) => step.elements)),
	);
	const source = indexSourceFields(retainedSteps, options.elements);
	issues.push(...constraintSourceIssues({ id: envelope.id }, source, options));
	const derivationChecks = derivationSupport
		? derivationSupport.check(
				{ id: envelope.id, entries: derivations.entries, ids: derivations.ids, source },
				options,
			)
		: undefined;
	issues.push(...(derivationChecks?.issues ?? unregisteredBoundDefaults(source, options)));
	issues.push(
		...payloadIssues(
			envelope.payload,
			retainedSteps.flatMap((step) => step.elements.map((element) => element.config)),
		),
	);

	const gridTheme = options.grid ?? getDefaultLayoutTheme().grid;
	const formShape = templateIssues('Form grid', envelope.grid, ['grid']);
	issues.push(...formShape, ...trackIssues('Form grid', envelope.grid, ['grid'], gridTheme));
	steps.forEach((step, index) => {
		const own = step.grid !== undefined;
		const label = own ? 'Step grid' : 'Form grid';
		const gridPath: Path = own ? ['steps', index, 'grid'] : ['grid'];
		const shape = own ? templateIssues(label, step.grid, gridPath) : formShape;
		if (own) issues.push(...shape, ...trackIssues(label, step.grid, gridPath, gridTheme));
		const scope = { gridPath, elements: placed[index] ?? [] };
		issues.push(...fieldPlacementIssues(label, stepGrid(envelope, step), scope, shape.length === 0, !own));
	});

	const view = parseView(
		envelope.view && typeof envelope.view.$type === 'string' ? envelope.view : undefined,
		{ id: envelope.id, stepCount: envelope.steps.length },
		options,
		formAppearance.childScope,
	);
	const formActions = parseOwnerActions(envelope.actions, options, []);
	issues.push(...view.issues, ...formActions.issues);

	if (issues.length > 0) {
		return { success: false, issues };
	}

	return {
		success: true,
		data: markNormalizedFormConfig(
			{
				...withAppearance(envelope, formAppearance.selection),
				steps: steps.map((step) => ({
					...step,
					elements: step.elements.map((element) =>
						brandElementTree(element as FormTaggedConfig, options.elements, derivationSupport),
					),
				})),
				view: view.view ?? envelope.view,
				actions: formActions.items ?? envelope.actions,
				...(envelope.derivations === undefined
					? {}
					: { derivations: derivations.entries.map(({ item }) => item) }),
			} as unknown as FormConfig,
			options.owner,
			options.values,
			derivationChecks?.unchecked,
			derivations.configs,
		),
	};
}

/**
 * What `strict` adds for a form this engine already normalized, which is otherwise returned as it is.
 *
 * @remarks Its elements passed every other check when it was normalized, so only the strict one runs, over the
 * normalized elements at their document paths. Each is copied without its brand (a non-enumerable property the
 * spread leaves out), as the check sees an element of a raw config, so a list's item resolves its sources the same
 * way whichever form it came in.
 */
function strictIssuesOfNormalized(config: FormConfig, options: ValidateFormOptions): FormValidationIssue[] {
	const retained = (element: FormTaggedConfig, path: Path): RetainedElement => {
		const authored = getElementChildren(element);
		const children = (authored ?? []).map((child, index) =>
			retained(child as FormTaggedConfig, [...path, ELEMENT_CHILDREN_KEY, index]),
		);
		const copy: FormTaggedConfig = { ...authoredElement(element) };
		return {
			config: authored
				? withElementChildren(
						copy,
						children.map((child) => child.config),
					)
				: copy,
			path,
			children,
		};
	};
	const steps = config.steps.map((step, index) => ({
		id: step.id,
		constraints: step.constraints,
		elements: step.elements.map((element, at) =>
			retained(element as FormTaggedConfig, ['steps', index, 'elements', at]),
		),
	}));
	const source = indexSourceFields(steps, options.elements);
	const support = supportOf(options.derivations);
	return [
		...constraintSourceIssues({ id: config.id }, source, options),
		...(support && config.derivations?.length
			? support.strictIssues({ id: config.id, derivations: config.derivations, source }, options)
			: []),
	];
}

/**
 * The payload keys that cannot travel: a reserved segment, or the name of a field.
 *
 * @remarks
 * The payload is data that travels with a submission and is never a value of the form, so a key that is
 * also a field would make one name mean two things in `submission.values`.
 */
function payloadIssues(
	payload: Readonly<Record<string, unknown>> | undefined,
	elements: readonly object[],
): FormValidationIssue[] {
	if (!payload) return [];
	const fieldNames = new Set(walkNamedElements(elements).map(({ path }) => path.split('.')[0]));
	return Object.keys(payload).flatMap((key) => {
		if (isReservedPathKey(key)) {
			return [
				codedIssue(
					['payload', key],
					`Payload key '${key}' is reserved: a key cannot start with '${ENGINE_KEY_PREFIX}' or be one of __proto__, constructor and prototype.`,
					'forms/reserved-segment',
					{ segment: key, key },
				),
			];
		}
		return fieldNames.has(key)
			? [
					codedIssue(
						['payload', key],
						`Payload key '${key}' names a field of the form; a payload key cannot be a field.`,
						'forms/payload-names-field',
						{ key },
					),
				]
			: [];
	});
}

/**
 * Parses the form's own shape (its id, steps, view and the like). Nothing deeper is checked when this
 * fails, so a malformed envelope is reported on its own.
 */
function parseEnvelope(config: unknown): ParseResult<FormConfigEnvelope> {
	const result = safeParseStandardSchema(formConfigEnvelopeSchema, config);
	if (!result.success) return { ok: false, issues: fromSchemaIssues(unknownFormKeyIssues(result.error.issues), []) };
	return { ok: true, data: result.data };
}
