import type { FormTaggedConfig } from '../../schemas/form-config.js';
import type { ElementConfig } from '../../schemas/field-config.js';
import { safeParseTree, type NodeLookup, type ParsedNode, type PartialNode } from '@schema-engine/registry';
import { mergeDerivedRules } from '../../schemas/validation/utils.js';
import type { BaseValidationRule } from '../../schemas/validation/types.js';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { authoredElement } from '../bound-default.js';
import { markNormalizedElementConfig, type NormalizedElementConfig } from '../normalized-form-config.js';
import {
	ELEMENT_CHILDREN_KEY,
	getElementChildren,
	withElementChildren,
	withoutElementChildren,
} from '../element-children.js';
import { resolveAppearance, withAppearance, type AppearanceScope } from '../resolve-appearance.js';
import { areaPlacementIssue, namedPlacementIssue, spanIssue, subgridIssue, type PlacedElement } from './grid-checks.js';
import { childPath, codedIssue, type FormValidationIssue, type Path } from './issues.js';
import type { ValidateFormOptions } from './options.js';
import { fromSchemaIssues, schemaIssuePath, unknownElementKeyIssues } from './schema-issues.js';
import { containerKindOf } from '../container-kind-of.js';
import { validateSync } from '../validate-once.js';
import { constraintSchemaIssues } from './constraint-checks.js';
import type { AnyElementRegistration } from '../../types/registration.js';
import type { ReadonlyConstraint } from '../../schemas/base-field.js';
import { ENGINE_KEY_PREFIX, isReservedNameSegment, isRowIndexSegment } from '../reserved-path-keys.js';
import { supportOf, type DerivationSupport } from '../../derivations/support.js';

/**
 * Holds each rule of an element to its registration, and replaces it with the rule as the registration parses it.
 *
 * @remarks
 * The element's own schema accepts a rule of any `$type`, so this is where a rule is held to the
 * registry. Every rule is checked, so a form with two bad rules reports both. An issue keeps the path
 * the registry gave it, laid under the rule: a refused option is at its key, a type nothing registers or
 * a handler that throws is at the rule's `$type`.
 */
function checkElementRules(
	item: FormTaggedConfig,
	checkRule: ValidateFormOptions['checkRule'],
	path: Path,
): { issues: FormValidationIssue[]; item: FormTaggedConfig } {
	if (!Array.isArray(item.rules)) return { issues: [], item };

	const issues: FormValidationIssue[] = [];
	const rules: unknown[] = [];
	const ids = new Set<string>();
	for (const [index, rule] of item.rules.entries()) {
		if (typeof rule !== 'object' || rule === null || !('$type' in rule) || typeof rule.$type !== 'string') {
			rules.push(rule);
			continue;
		}
		if ('id' in rule && typeof rule.id === 'string' && rule.id.length > 0) {
			if (ids.has(rule.id)) {
				issues.push(
					codedIssue(
						[...path, 'rules', index, 'id'],
						`Rule id '${rule.id}' is a duplicate: the rule ids of an element must be unique.`,
						'forms/duplicate-rule-id',
						{ id: rule.id },
					),
				);
			}
			ids.add(rule.id);
		}
		const checked = checkRule(rule as { $type: string });
		if (checked.ok) {
			rules.push(checked.rule);
			continue;
		}
		for (const issue of checked.issues) {
			issues.push({ ...issue, path: [...path, 'rules', index, ...issue.path] });
		}
	}
	return { issues, item: { ...item, rules } };
}

/** The pairs of attributes that bound one quantity from below and from above. */
const BOUND_PAIRS = [
	['min', 'max'],
	['minLength', 'maxLength'],
	['minItems', 'maxItems'],
	['minSize', 'maxSize'],
] as const;

/**
 * The first pair of numeric bounds whose lower bound is above its upper one, which no value can meet.
 *
 * @remarks Read from the attributes, defaults applied, so a slider's `min: 150` contradicts its default `max` of 100.
 */
function contradictoryBounds(config: FormTaggedConfig, path: Path): FormValidationIssue | undefined {
	for (const [lower, upper] of BOUND_PAIRS) {
		const low = config[lower];
		const high = config[upper];
		if (typeof low === 'number' && typeof high === 'number' && low > high) {
			return codedIssue(
				[...path, lower],
				`Element '${config.$type}' has ${lower} ${low} above its ${upper} ${high}, so no value can meet both.`,
				'forms/contradictory-bounds',
				{ type: config.$type, lowerKey: lower, lower: low, upperKey: upper, upper: high },
			);
		}
	}
	return undefined;
}

/**
 * The config with the rules its registration derives from it (its `derivedRules`) merged into its
 * `rules` by `mergeDerivedRules`, and an issue for each authored rule whose id a merged derived rule also has.
 *
 * @remarks Merged into the validated config, so every check reads one set of rules. Validating it again merges nothing
 * twice: each derived rule is already there, and holds itself. An authored rule that takes a derived rule's id
 * (`complete-code`) without taking its place would leave two rules with one id, which validating the config again
 * refuses, so it is `forms/duplicate-rule-id` here, at the authored rule.
 */
function withDerivedRules(
	config: FormTaggedConfig,
	registration: AnyElementRegistration,
	path: Path,
): { config: FormTaggedConfig; issues: FormValidationIssue[] } {
	const derived = registration.kind === 'input' ? registration.derivedRules?.(config) : undefined;
	if (!derived?.length) return { config, issues: [] };
	const authored = Array.isArray(config.rules) ? (config.rules as BaseValidationRule[]) : [];
	const element = {
		name: typeof config.name === 'string' ? config.name : undefined,
		id: typeof config.id === 'string' ? config.id : undefined,
	};
	const rules = mergeDerivedRules(element, authored, derived);
	const derivedIds = new Set(rules.slice(authored.length).map((rule) => rule.id));
	const issues = authored.flatMap((rule, index) =>
		typeof rule.id === 'string' && derivedIds.has(rule.id)
			? [
					codedIssue(
						[...path, 'rules', index, 'id'],
						`Rule id '${rule.id}' is a duplicate: the element derives a rule with that id, which this rule does not take the place of. Give this rule another id.`,
						'forms/duplicate-rule-id',
						{ id: rule.id },
					),
				]
			: [],
	);
	return { config: { ...config, rules }, issues };
}

/** The first segment of an element's name that the engine reserves. */
function reservedNameSegment(item: FormTaggedConfig): string | undefined {
	return typeof item.name === 'string' ? item.name.split('.').find(isReservedNameSegment) : undefined;
}

/**
 * An element whose own schema passed, as the checks that read a whole step see it: its own parsed config, where it sits
 * in the document, and the children that parsed.
 *
 * @remarks
 * It is built from the registry's `children` alone, so it is finite (a cycle stops in the registry) and holds no
 * rejected node. `config` is the node's own schema output with `elements` replaced by the `config` of each retained
 * child, so an element with an issue of its own still counts for the step's constraints, the payload and the grid.
 */
export interface RetainedElement {
	config: FormTaggedConfig;
	path: Path;
	children: RetainedElement[];
}

/** A step as the checks that read a whole step see it: its retained elements and its own constraints. */
export interface RetainedStep {
	readonly id: string;
	readonly elements: readonly RetainedElement[];
	readonly constraints?: readonly ReadonlyConstraint[];
}

/** What {@link parseElementNode} returns: the issues found, the element when it has none, and what parsed. */
interface ParsedElement {
	issues: FormValidationIssue[];
	/** The element, with its rules parsed, its appearance resolved and its children checked. Only when it has no issue. */
	item?: FormTaggedConfig;
	/** What parsed, unless the element's own schema failed. */
	retained?: RetainedElement;
}

type ElementTreeNode = ParsedNode<AnyElementRegistration> | PartialNode<AnyElementRegistration>;

/** The placement items of a retained element, each child with its own path. */
export function placedFromRetained({ config, path, children }: RetainedElement): PlacedElement {
	return { element: config, path, children: children.map(placedFromRetained) };
}

const lookupRegistrations = new WeakMap<AnyElementRegistration, AnyElementRegistration>();
const bindableLookupRegistrations = new WeakMap<AnyElementRegistration, AnyElementRegistration>();

/**
 * Runs an element's schema on the node without the keys the engine reads itself, and words an unknown key in the
 * node's config as `forms/unknown-element-key` ({@link unknownElementKeyIssues}).
 *
 * @remarks
 * `appearance` is left out because forms resolves it down the tree and writes the resolved pick back after the schema.
 * `elements` is left out of an element that declares no child path, so `checkElementNode` reports it once as
 * `forms/no-child-path` and still runs the node's other checks. So a strict schema never sees a key the engine owns.
 *
 * An unknown key is read from Zod's `unrecognized_keys`, on the node or in an object it holds; a strict schema of
 * another library reports its own issue.
 *
 * With derivations registered, each `bindable` key also accepts a reference (`widenValidate`), so the schema the engine
 * parses a document with is wider than the registration's own, which stays the resolved shape.
 */
function elementSchema(registration: AnyElementRegistration, support: DerivationSupport | undefined): StandardSchemaV1 {
	const own: StandardSchemaV1['~standard']['validate'] = (value) => validateSync(registration.schema, value);
	const validate = support ? support.widenValidate(registration, own) : own;
	const engineKeys = registration.childPaths === undefined ? ['appearance', ELEMENT_CHILDREN_KEY] : ['appearance'];
	const reword = (result: StandardSchemaV1.Result<unknown>): StandardSchemaV1.Result<unknown> =>
		result.issues ? { issues: unknownElementKeyIssues(result.issues, registration.$type) } : result;
	return {
		'~standard': {
			version: 1,
			vendor: registration.schema['~standard'].vendor,
			validate: (node, options) => {
				const value = typeof node === 'object' && node !== null ? authoredElement(node) : node;
				const input =
					typeof value === 'object' && value !== null && engineKeys.some((key) => key in value)
						? Object.fromEntries(Object.entries(value).filter(([key]) => !engineKeys.includes(key)))
						: value;
				const result = validate(input, options);
				return result instanceof Promise ? result.then(reword) : reword(result);
			},
		},
	};
}

/**
 * The element registry as {@link safeParseTree} reads it: each registration's schema runs as {@link elementSchema}
 * runs it.
 *
 * @remarks A wrapped registration is made once per registration, and the lookup carries the registry's `kind` and `hint`.
 */
function elementTreeLookup(
	registry: ValidateFormOptions['elements'],
	support: DerivationSupport | undefined,
): NodeLookup<AnyElementRegistration> {
	const wrappers = support ? bindableLookupRegistrations : lookupRegistrations;
	return {
		kind: registry.kind,
		hint: registry.hint,
		get: (type) => {
			const registration = registry.get(type);
			if (!registration) return undefined;
			let wrapped = wrappers.get(registration);
			if (!wrapped) {
				wrapped = { ...registration, schema: elementSchema(registration, support) };
				wrappers.set(registration, wrapped);
			}
			return wrapped;
		},
	};
}

/**
 * The authored value at a document path, read from the authored element the path starts under.
 *
 * @param root - The authored element, at `rootPath` in the document
 */
function authoredAt(root: unknown, rootPath: Path, path: Path): unknown {
	let current = root;
	for (const key of path.slice(rootPath.length)) {
		if (typeof current !== 'object' || current === null) return undefined;
		current = (current as Record<PropertyKey, unknown>)[key];
	}
	return current;
}

interface ElementPass {
	root: unknown;
	rootPath: Path;
	checkRule: ValidateFormOptions['checkRule'];
}

/** The node's own config: the data of a node of a parsed document, the schema output of a node of a partial tree. */
function ownConfig(node: ElementTreeNode): FormTaggedConfig {
	return ('output' in node ? node.output : node.data) as FormTaggedConfig;
}

/**
 * The first issue of the grid checks of a node. They overlap on the same keys, so one issue says what is wrong.
 */
function gridIssue(
	config: FormTaggedConfig,
	nested: boolean,
	registration: AnyElementRegistration,
): FormValidationIssue | undefined {
	return (
		namedPlacementIssue(config) ??
		areaPlacementIssue(config, nested) ??
		spanIssue(config) ??
		subgridIssue(config, containerKindOf(registration))
	);
}

/**
 * Runs the checks forms adds on a node whose own schema passed, and on its children, in one pass.
 *
 * @remarks
 * A node reports every family that fails (rules, reserved name, grid, appearance), and its children are always
 * checked, so one call reports every issue of the element. Within the grid family the first issue wins, as the checks
 * overlap on the same keys. A node's own issues come before its children's. The authored `appearance` is read at the
 * node's `path`, since the schema never saw it. The child scope for appearance is the resolved one even when the pick
 * has an issue.
 *
 * An element that declares no child path holds no children: `elements` on it, authored or added by its schema, is one
 * issue, its other families are still checked, its children are not, and its retained config has no `elements`, so no
 * step check walks what was never validated.
 */
function checkElementNode(
	node: ElementTreeNode,
	pass: ElementPass,
	appearance: AppearanceScope,
	nested: boolean,
): { issues: FormValidationIssue[]; item?: FormTaggedConfig; retained: RetainedElement } {
	const path = schemaIssuePath(node.path);
	const declared = ownConfig(node);
	const authored = authoredAt(pass.root, pass.rootPath, path);
	const issues: FormValidationIssue[] = [];

	const holdsNone = node.registration.childPaths === undefined;
	const authoredChildren =
		typeof authored === 'object' && authored !== null && Object.hasOwn(authored, ELEMENT_CHILDREN_KEY);
	if (holdsNone && (authoredChildren || declared[ELEMENT_CHILDREN_KEY] !== undefined)) {
		issues.push(
			codedIssue(
				[...path, ELEMENT_CHILDREN_KEY],
				`Element '${node.$type}' declares no child path, so it cannot hold elements.`,
				'forms/no-child-path',
				{ type: node.$type },
			),
		);
	}
	const own: FormTaggedConfig = holdsNone ? (withoutElementChildren(declared) as FormTaggedConfig) : declared;

	const checkedRules = checkElementRules(own, pass.checkRule, path);
	issues.push(...checkedRules.issues, ...constraintSchemaIssues(own, path));
	const derived =
		checkedRules.issues.length > 0 ? undefined : withDerivedRules(checkedRules.item, node.registration, path);
	issues.push(...(derived?.issues ?? []));
	const config = derived?.config ?? own;

	const reserved = reservedNameSegment(config);
	if (reserved) {
		issues.push(
			codedIssue(
				[...path, 'name'],
				`Field name '${String(config.name)}' uses the reserved segment '${reserved}': a name cannot start with '${ENGINE_KEY_PREFIX}', be all digits, or be one of $, __proto__, constructor and prototype.`,
				isRowIndexSegment(reserved) ? 'forms/digit-segment' : 'forms/reserved-segment',
				{ name: String(config.name), segment: reserved },
			),
		);
	}

	const bounds = contradictoryBounds(config, path);
	if (bounds) issues.push(bounds);

	const grid = gridIssue(config, nested, node.registration);
	if (grid) issues.push({ ...grid, path: [...path, ...grid.path] });

	const authoredAppearance =
		typeof authored === 'object' && authored !== null && 'appearance' in authored ? authored.appearance : undefined;
	const elementAppearance = resolveAppearance(authoredAppearance, appearance, {
		subject: `Element '${config.$type}'`,
		path,
		supported: node.registration.appearanceAxes ?? [],
	});
	issues.push(...elementAppearance.issues);

	const slot = node.children.find(({ keys }) => keys.length === 1 && keys[0] === ELEMENT_CHILDREN_KEY);
	const nextChildren: FormTaggedConfig[] = [];
	const retainedChildren: RetainedElement[] = [];
	for (const child of slot?.nodes ?? []) {
		const checked = checkElementNode(child, pass, elementAppearance.childScope, true);
		issues.push(...checked.issues);
		retainedChildren.push(checked.retained);
		if (checked.item) nextChildren.push(checked.item);
	}

	const holdsChildren = slot !== undefined && Array.isArray(own[ELEMENT_CHILDREN_KEY]);
	const retained: RetainedElement = {
		config: holdsChildren
			? withElementChildren(
					own,
					retainedChildren.map((child) => child.config),
				)
			: own,
		path,
		children: retainedChildren,
	};
	if (issues.length > 0) return { issues, retained };

	const resolved = withAppearance(config, elementAppearance.selection);
	return { issues, item: holdsChildren ? withElementChildren(resolved, nextChildren) : resolved, retained };
}

/**
 * Validates one element and everything it holds, as the registry's tree walk reads them, then runs forms' own checks on
 * what parsed.
 *
 * @remarks
 * The registry walk reads the children as authored and holds each parent schema to its child paths, so a schema that
 * drops, reorders or injects children is a `RegistryError`, not a different form. When the document has issues the
 * registry still returns the nodes that parsed, and forms' checks (names, rules, grid, appearance) run on them, so the
 * issues come in one pass: the registry's first, then forms', parent before children, in document order. Throws
 * `RegistryError` as `safeParseTree` does.
 */
export function parseElementNode(
	item: unknown,
	elementRegistry: ValidateFormOptions['elements'],
	checkRule: ValidateFormOptions['checkRule'],
	path: Path,
	appearance: AppearanceScope,
	derivations?: ValidateFormOptions['derivations'],
): ParsedElement {
	const parsed = safeParseTree(elementTreeLookup(elementRegistry, supportOf(derivations)), item, { path });
	const registryIssues = parsed.success ? [] : fromSchemaIssues(parsed.issues, []);
	if (!parsed.tree) return { issues: registryIssues };
	const checked = checkElementNode(parsed.tree, { root: item, rootPath: path, checkRule }, appearance, false);
	const issues = [...registryIssues, ...checked.issues];
	return issues.length > 0
		? { issues, retained: checked.retained }
		: { issues, item: checked.item, retained: checked.retained };
}

/**
 * Validates the elements of a step. `items` holds the elements with no issue, for normalization; `retained` holds
 * every element whose own schema passed, with the children that did, for the checks that read a whole step.
 */
export function parseElementList(
	items: readonly unknown[],
	elementRegistry: ValidateFormOptions['elements'],
	checkRule: ValidateFormOptions['checkRule'],
	parentPath: Path,
	appearance: AppearanceScope,
	derivations?: ValidateFormOptions['derivations'],
): { issues: FormValidationIssue[]; items: FormTaggedConfig[]; retained: RetainedElement[] } {
	const next: FormTaggedConfig[] = [];
	const retained: RetainedElement[] = [];
	const issues: FormValidationIssue[] = [];
	for (let index = 0; index < items.length; index += 1) {
		const parsed = parseElementNode(
			items[index],
			elementRegistry,
			checkRule,
			childPath(parentPath, index),
			appearance,
			derivations,
		);
		issues.push(...parsed.issues);
		if (parsed.retained) retained.push(parsed.retained);
		if (parsed.item) next.push(parsed.item);
	}
	return { issues, items: next, retained };
}

/** Whether an element registration declares the value its element holds: only an input can, and a container does not. */
const declaresValue = (
	registration: AnyElementRegistration | undefined,
): registration is Extract<AnyElementRegistration, { kind: 'input' }> =>
	registration?.kind === 'input' && typeof registration.value === 'function';

export function brandElementTree(
	config: FormTaggedConfig,
	elementRegistry: ValidateFormOptions['elements'],
	support?: DerivationSupport,
): NormalizedElementConfig {
	const children = getElementChildren(config);
	const next = children
		? withElementChildren(
				config,
				children.map((child) => brandElementTree(child as FormTaggedConfig, elementRegistry, support)),
			)
		: config;
	const registration = elementRegistry.get(config.$type);
	return markNormalizedElementConfig(
		next as unknown as ElementConfig,
		containerKindOf(registration),
		declaresValue(registration) && registration.value,
		declaresValue(registration) && registration.falseIsUnanswered === true,
		support?.moveBoundDefault,
	);
}
