import './form-array-elements.css';
import { customElement, onEvent, prop, RadiantElement, state } from '@ecopages/radiant';
import { onContextUpdate } from '@ecopages/radiant/context';
import { RuiButton } from '@ecopages/radiant-ui/button';
import { RuiFieldError } from '@ecopages/radiant-ui/field';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { MapItems } from '@ecopages/jsx/client';
import { computed, peek, state as createState, type State } from '@ecopages/signals';
import { FormElements } from '../../components/internals/form-elements.js';
import { resolveFormEngine } from '../../contexts/resolve-form-engine.js';
import {
	peekOwningDerivedReader,
	peekOwningFieldErrors,
	peekOwningParticipation,
	peekOwningRowIds,
	renderWithContainerState,
	renderWithDerivedReader,
	renderWithFieldErrors,
	renderWithParticipation,
	renderWithRowIds,
} from '../../contexts/form-engine-owner.js';
import { formEngineContext } from '../../components/provider.js';
import type { ArrayElementsProps } from './form-array-elements.types.js';
import {
	arrayItemScope,
	createArrayRowDefault,
	seedArrayRows,
	usesScalarArrayItem,
	type FormEngineRuntime as FormEngine,
	isFieldRequired,
	getValueAtPath,
	setValueAtPath,
} from '@schema-engine/forms';
import {
	issueText,
	selectFieldState,
	type FormIssueFormatter,
	type FormStateContainer,
} from '@schema-engine/forms/state-container';
import { formInstanceContext, type FormInstanceContextValue } from '../../contexts/form-instance-context.js';
import { containerState, isRenderedRequired } from '../../lib/field-rules.js';
import { RequiredMarker } from '../field-group.js';
import { followWhileConnected } from '../../lib/follow-while-connected.js';
import { withEngineChildren } from '../../lib/with-engine-children.js';
import { mergeFieldGridHost } from '../../hooks/grid-styles.js';
import { ChildGrid } from '../../components/internals/child-grid.js';
import { getAppearanceAttributes } from '@schema-engine/layout';

function TrashIcon() {
	return (
		<svg
			class="se-form-array__icon"
			viewBox="0 0 24 24"
			aria-hidden="true"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<path d="M3 6h18" />
			<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
			<path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
			<path d="M10 11v6" />
			<path d="M14 11v6" />
		</svg>
	);
}

function PlusIcon() {
	return (
		<svg
			class="se-form-array__icon"
			viewBox="0 0 24 24"
			aria-hidden="true"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<path d="M12 5v14" />
			<path d="M5 12h14" />
		</svg>
	);
}

/**
 * @remarks
 * The form's start values replace the array's own `defaultValue`, an absent array included: a list the start values
 * leave out (its default refused, or a snapshot without it) starts with no rows. The `defaultValue` is read only when
 * the array renders with no start values at all, as a standalone element.
 */
function createInitialArrayValue(config: ArrayElementsProps): unknown[] | undefined {
	if (config.initialFormValues) {
		const rows = getValueAtPath(config.initialFormValues, config.name);
		return Array.isArray(rows) ? rows : undefined;
	}
	const configuredRows = [config.defaultValue].find(Array.isArray);
	const scalar = usesScalarArrayItem(config, config.elements);
	const rows = seedArrayRows(
		config,
		configuredRows?.map((row) => structuredClone(row)),
		scalar,
	);
	return rows.length || configuredRows ? rows : undefined;
}

/**
 * One row of the array, as `MapItems` receives it.
 *
 * @remarks
 * `index` is part of the row because the row's field names (`contacts.0.role`) and its remove label
 * are built from it, and `config` and `engine` because the row callback runs once per item. A row whose
 * index, config or engine changes is a new object under the same key, so the renderer patches its nodes
 * in place; an unchanged row stays the same object and is skipped.
 */
interface ArrayRow {
	readonly id: string;
	readonly index: number;
	readonly config: ArrayElementsProps;
	readonly engine?: FormEngine;
}

/** Whether the array as a whole is disabled and required. */
interface ArrayState {
	readonly disabled: boolean;
	readonly required: boolean;
}

/** The state the render put on the config, which holds until a container says otherwise. */
function renderedState(config: ArrayElementsProps): ArrayState {
	return {
		disabled: config.disabled === true || config.ownDisabled === true,
		required: isRenderedRequired(config),
	};
}

interface ArrayContentProps {
	config: ArrayElementsProps;
	/**
	 * The array's state, which its rows and buttons render with.
	 *
	 * @remarks Read when each of them renders, as `initialValues` is: a row appended later must see the state now.
	 */
	arrayState: () => ArrayState;
	rows: State<readonly ArrayRow[]>;
	/**
	 * The values a row's fields render their `value` from.
	 *
	 * @remarks Read when each row renders, not once with the view: a row appended later renders without the host
	 * rendering again, and must see the values the container created it with.
	 */
	initialValues: () => Record<string, unknown>;
	renderValues: Record<string, unknown>;
	/**
	 * The text of each server error by field path, for the rows a server renders.
	 *
	 * @remarks Captured while the form renders, since the rows render after its scope has closed.
	 */
	fieldErrors?: Readonly<Record<string, string>>;
	/**
	 * The server's reader of the derivations' results, for a bound element in a row to print them.
	 *
	 * @remarks Captured while the form renders, as `fieldErrors` is.
	 */
	derived?: ReturnType<typeof peekOwningDerivedReader>;
	/**
	 * The participation a row shows, disables and requires its fields by, read when the row renders.
	 *
	 * @remarks The server's is captured while the form renders, as `fieldErrors` is. Without it a row evaluates its
	 * constraints on its own, with the values the host last rendered, which hold none of a row appended since.
	 */
	participation: () => ReturnType<typeof peekOwningParticipation>;
	/**
	 * The row ids the server's container gave each array, for an array inside a row to render its rows with.
	 *
	 * @remarks Captured while the form renders, as `fieldErrors` is.
	 */
	rowIds?: ReturnType<typeof peekOwningRowIds>;
	fieldError?: string;
}

/**
 * @remarks
 * The error region is a controlled `RuiFieldError`: no `rui-field` wraps the array to fill it, so the
 * array passes its message as `error`.
 *
 * A disabled array, authored or by a constraint, renders its rows and its add
 * and remove buttons disabled, and its rows get the required marker as a
 * fieldset's children do (`containerState`). When a constraint changes
 * that, `se-form-array` writes it to the buttons and the legend's marker, and
 * each field of a row follows it through its own `se-field`.
 */
function arrayErrorId(config: ArrayElementsProps): string {
	return `${config.instanceId ?? config.id ?? config.name}-error`;
}

function arrayDescriptionId(config: ArrayElementsProps): string {
	return `${config.instanceId ?? config.id ?? config.name}-description`;
}

/**
 * The owning fieldset's `aria-describedby`: the description while the config has one, then the error while there is
 * one, in the order `rui-field` names them for every other element.
 */
function arrayDescribedBy(config: ArrayElementsProps, fieldError: string | undefined): string | undefined {
	const ids = [
		...(config.description ? [arrayDescriptionId(config)] : []),
		...(fieldError ? [arrayErrorId(config)] : []),
	];
	return ids.length ? ids.join(' ') : undefined;
}

function renderArrayContent({
	config,
	arrayState,
	rows,
	initialValues,
	renderValues,
	fieldError,
	fieldErrors,
	derived,
	participation,
	rowIds,
}: ArrayContentProps) {
	const count = computed(() => rows.get().length);
	const maxItems = config.maxItems;

	return (
		<div class="se-form-array">
			{computed(() =>
				count.get() === 0 ? (
					<p class="se-form-array__empty">{config.emptyStateMessage || 'No items added yet'}</p>
				) : null,
			)}
			<MapItems each={rows}>
				{({ id, index, config, engine }) => {
					const removeLabel = config.removeButtonText || 'Remove item';
					const minItems = config.minItems ?? 0;
					const isSingleField = usesScalarArrayItem(config, config.elements);
					const scope = arrayItemScope(config.name, index, id, {
						scalar: isSingleField,
						parentInstanceId: config.instanceId,
					});
					const row = () => (
						<div class="se-form-array__item" key={id} data-se-row-id={id}>
							<ChildGrid elements={config.elements} engine={engine} class="se-form-array__fields">
								<FormElements
									elements={config.elements}
									engine={engine}
									initialValues={initialValues()}
									values={renderValues}
									namePrefix={scope.namePrefix}
									nameStrategy={scope.nameStrategy}
									instanceId={scope.instanceId}
								/>
							</ChildGrid>
							{computed(() =>
								count.get() > minItems ? (
									<RuiButton
										type="button"
										class="se-form-array__remove"
										variant="outline"
										size="sm"
										square
										disabled={arrayState().disabled}
										aria-label={`${removeLabel} ${index + 1}`}
									>
										<TrashIcon />
									</RuiButton>
								) : null,
							)}
						</div>
					);
					const scopedRow = () =>
						renderWithContainerState(containerState({ ...config, ...arrayState() }), row);
					return renderWithRowIds(rowIds, () =>
						renderWithParticipation(participation(), () =>
							renderWithDerivedReader(derived, () => renderWithFieldErrors(fieldErrors, scopedRow)),
						),
					);
				}}
			</MapItems>
			{computed(() =>
				!maxItems || count.get() < maxItems ? (
					<RuiButton
						type="button"
						class="se-form-array__add"
						variant="outline"
						disabled={arrayState().disabled}
					>
						<PlusIcon />
						{config.addButtonText || 'Add item'}
					</RuiButton>
				) : null,
			)}
			<RuiFieldError id={arrayErrorId(config)} error={fieldError ?? ''} />
		</div>
	);
}

@customElement('se-form-array')
export class SeFormArray extends RadiantElement {
	declare readonly [JSX_PROPS]?: { config: ArrayElementsProps };

	@prop({ type: Object }) config!: ArrayElementsProps;

	@state private engine?: FormEngine;
	private container?: FormStateContainer;
	private formatIssue?: FormIssueFormatter;
	private preservedHydratedContainer = false;
	private readonly rows = createState<readonly ArrayRow[]>([]);
	private viewHoldsServerRows = false;
	/** Whether a config carries a `disabled` the form's state does not hold: see {@link currentState}. */
	private ownDisabled?: { readonly config: ArrayElementsProps; readonly disabled: boolean };

	@state private fieldError?: string;

	private readonly followContainer = followWhileConnected<FormStateContainer>(this, (container) => {
		const stop = container.subscribe(() => this.syncFromContainer());
		this.syncFromContainer();
		return stop;
	});

	/**
	 * Follows the form instance's container, which a new config or engine replaces.
	 *
	 * @remarks
	 * The rows come from the container's `rowIds`, so they never get out of step with its values, and the
	 * array's own error is the container's error at the array's path: no `rui-field` wraps the array to
	 * present it, and `rui-form` ignores errors it has no control for.
	 */
	@onContextUpdate({ context: formInstanceContext, requestUpdate: false })
	onFormInstance(value: FormInstanceContextValue | undefined): void {
		this.formatIssue = value?.formatIssue;
		const container = value?.runtime?.container;
		const replaced = container !== this.container;
		this.container = container;
		this.followContainer(container);
		if (!replaced) this.syncFromContainer();
	}

	/**
	 * Follows the engine the enclosing renderer publishes, including one bound after this host connected.
	 *
	 * @remarks The rows carry the engine they render with, so an engine that arrives rebuilds them.
	 */
	@onContextUpdate({ context: formEngineContext, select: (context) => context?.engine, requestUpdate: false })
	onRendererEngine(engine: FormEngine | undefined): void {
		if (!engine || this.engine === engine) return;
		this.engine = engine;
		this.syncFromContainer();
	}

	/** Takes the rows and the array's own error from the container's current snapshot. */
	private syncFromContainer(): void {
		const { container, config } = this;
		if (!container || !config?.name) return;
		const snapshot = container.getSnapshot();
		const issue = selectFieldState(snapshot, config.name).error;
		this.fieldError = issue && issueText(issue, config.name, this.formatIssue);
		this.describeGroup();
		this.setRows(snapshot.rowIds[config.name] ?? []);
		this.syncButtons();
	}

	/**
	 * The array's state now: the container's at its path, which has the constraints and authored `disabled` of the
	 * array and of the containers around it.
	 *
	 * @remarks
	 * The config carries the state of the render it came from, so its `disabled` is its own when it says so
	 * (`ownDisabled`), or when the container did not hold it when the config was first seen, as for a control of
	 * `se-field`.
	 */
	private currentState(): ArrayState {
		const { config, container } = this;
		if (!container) return renderedState(config);
		const { disabled, required } = selectFieldState(container.getSnapshot(), config.name);
		if (this.ownDisabled?.config !== config) {
			const own = config.ownDisabled === true || (config.disabled === true && !disabled);
			this.ownDisabled = { config, disabled: own };
		}
		return { disabled: disabled || this.ownDisabled.disabled, required };
	}

	/**
	 * Writes the array's state to its add and remove buttons.
	 *
	 * @remarks Written to the nodes, since the buttons of the rows a server rendered have no view to render again.
	 */
	private syncButtons(): void {
		const { disabled } = this.currentState();
		for (const button of this.querySelectorAll('.se-form-array__add, .se-form-array__remove')) {
			if (button.closest('se-form-array') === this) button.toggleAttribute('disabled', disabled);
		}
	}

	/**
	 * @remarks
	 * The fieldset and its legend are rendered by `FormArrayElements`, outside this host's view, so its
	 * `aria-describedby` and required marker are written here, their one owner, on connect and on every container
	 * change: the error is named only while the error region has text.
	 */
	private describeGroup(): void {
		const group = this.parentElement;
		if (!group?.matches('fieldset') || !this.config) return;
		const describedBy = arrayDescribedBy(this.config, this.fieldError);
		if (describedBy) group.setAttribute('aria-describedby', describedBy);
		else group.removeAttribute('aria-describedby');
		const marker = group.querySelector(':scope > legend > [data-se-required-marker]');
		marker?.toggleAttribute('hidden', !(this.currentState().required || isFieldRequired(this.config.rules)));
	}

	/** The config rows are shaped and rendered from: see {@link withEngineChildren}. */
	private definedConfig(): ArrayElementsProps {
		const engine = this.resolveEngine();
		return engine ? withEngineChildren(this.config, engine) : this.config;
	}

	private initialArrayValue(): unknown[] | undefined {
		return createInitialArrayValue(this.definedConfig());
	}

	private currentValues(): Record<string, unknown> {
		return this.container?.getSnapshot().values ?? this.config.initialFormValues ?? {};
	}

	/**
	 * The values the rows' fields render their `value` from.
	 *
	 * @remarks
	 * Once there is a container these are its current values, so a row appended on the client, or one renamed by a
	 * removal before it, renders the value its field holds instead of none: a number field's step base is its `value`
	 * attribute, so a default off the step grid would otherwise fail `stepMismatch`. Before then, the start values.
	 */
	private rowInitialValues(): Record<string, unknown> {
		if (this.container) return this.currentValues();
		const values = structuredClone(this.config.initialFormValues ?? {});
		const arrayValue = this.initialArrayValue();
		if (arrayValue) setValueAtPath(values, this.config.name, arrayValue);
		return values;
	}

	/**
	 * @remarks
	 * Read from the renderer's context (see {@link onRendererEngine}). A host that is not connected is
	 * being rendered by the owning render, which is the only place its engine can come from.
	 */
	private resolveEngine(): FormEngine | undefined {
		return this.engine ?? (this.isConnected ? undefined : resolveFormEngine(this));
	}

	/** The ids the server rendered, until the container answers with its own, which are the same. */
	private get ids(): readonly string[] {
		return this.container?.getSnapshot().rowIds[this.config.name] ?? this.config.ssrRowIds ?? [];
	}

	/**
	 * Whether the first hydrated render places the server rows through `this.slotted`.
	 *
	 * @remarks Placing the slotted nodes keeps the server container, so its child controls upgrade against the server rows. Later updates render the current keyed rows normally.
	 */
	private preserveHydratedContainer(): boolean {
		if (this.preservedHydratedContainer || !this.isConnected || !this.isServerRendered) return false;
		this.preservedHydratedContainer = this.slotted !== null;
		this.viewHoldsServerRows = this.preservedHydratedContainer;
		return this.preservedHydratedContainer;
	}

	private renderedIds(): string[] {
		return peek(this.rows).map(({ id }) => id);
	}

	/**
	 * Publishes the row ids to the list signal.
	 *
	 * @remarks
	 * A row whose id, index, config and engine are unchanged keeps its object, so `MapItems` skips it. The first
	 * hydrated render places the server rows through `this.slotted` and has no list mounted, so the first
	 * change of the ids after it renders the host once to mount the list in their place. An engine arriving
	 * alone leaves the server rows in place, and with no engine they stay too, as no list could render in their
	 * place; a config change re-runs `render`, which reads `config`, so the list is mounted with the new config.
	 */
	private setRows(ids: readonly string[]): void {
		const engine = this.resolveEngine();
		const config = this.definedConfig();
		const current = peek(this.rows);
		const known = new Map(current.map((row) => [row.id, row]));
		const next = ids.map((id, index) => {
			const row = known.get(id);
			return row?.index === index && row.config === config && row.engine === engine
				? row
				: { id, index, config, engine };
		});
		if (next.length === current.length && next.every((row, index) => row === current[index])) return;
		this.rows.set(next);
		const sameShape = next.length === current.length && next.every((row, index) => row.id === current[index]?.id);
		if (engine && this.viewHoldsServerRows && !sameShape) {
			this.viewHoldsServerRows = false;
			this.requestUpdate();
		}
	}

	private emptyItem(): unknown {
		const config = this.definedConfig();
		return createArrayRowDefault(config, usesScalarArrayItem(config, config.elements));
	}

	protected override onConnected(): void {
		this.engine ??= resolveFormEngine(this);
		this.describeGroup();
		this.setRows(this.ids);
	}

	/**
	 * @remarks
	 * `append` takes one row or a list of them, so a row that is itself a list has to be passed in one.
	 *
	 * The buttons are not wired in the view: the first hydrated render adopts server markup that carries no handlers,
	 * so the host listens for them. `closest('se-form-array')` must be this host, or a nested array's buttons would
	 * also add to or remove from the outer array.
	 */
	@onEvent({ type: 'click', selector: '.se-form-array__add' })
	onAdd(event: Event): void {
		if (!this.ownsControl(event) || !this.container) return;
		const maxItems = this.config.maxItems;
		if (maxItems && this.ids.length >= maxItems) {
			return;
		}
		this.container.fieldArray(this.config.name).append([this.emptyItem()]);
	}

	@onEvent({ type: 'click', selector: '.se-form-array__remove' })
	onRemove(event: Event): void {
		if (!this.ownsControl(event) || !this.container) return;
		const id = (event.target as Element).closest('[data-se-row-id]')?.getAttribute('data-se-row-id');
		if (this.ids.length <= (this.config.minItems ?? 0)) {
			return;
		}
		const index = this.ids.indexOf(id ?? '');
		if (index >= 0) this.container.fieldArray(this.config.name).remove(index);
	}

	private ownsControl(event: Event): boolean {
		return (event.target as Element | null)?.closest('se-form-array') === this;
	}

	override render(): JsxRenderable {
		const config = this.config;
		if (!config) {
			return null;
		}
		if (this.preserveHydratedContainer()) return this.slotted;
		const engine = this.resolveEngine();
		if (!engine && !this.isConnected) return this.slotted;
		if (!engine && this.renderedIds().length > 0) return null;
		this.setRows(this.renderedIds());
		const renderValues = this.currentValues();

		return renderArrayContent({
			config,
			arrayState: () => this.currentState(),
			participation: () => this.container?.getSnapshot().participation,
			rows: this.rows,
			initialValues: () => this.rowInitialValues(),
			renderValues,
			fieldError: this.fieldError,
		});
	}
}

/**
 * @remarks
 * The server rows are rendered here and handed to `se-form-array` as children: the host's own view is serialized after
 * the owning render's engine scope has closed, so it cannot render rows itself on the server. The host places them with
 * `this.slotted`, which lets Radiant mark their position instead of serializing a second copy in a slotted template.
 */
export function FormArrayElements(config: ArrayElementsProps) {
	const engine = resolveFormEngine();
	const { ssrRowIds, initialFormValues, ...fieldConfig } = engine ? withEngineChildren(config, engine) : config;
	const fieldHost = mergeFieldGridHost(fieldConfig.grid, fieldConfig.style, engine?.getLayout());
	const initialValues = structuredClone(initialFormValues ?? {});
	const initialRows = createInitialArrayValue({ ...fieldConfig, initialFormValues });
	if (initialRows) setValueAtPath(initialValues, fieldConfig.name, initialRows);
	const arrayConfig = {
		...fieldConfig,
		ssrRowIds: ssrRowIds ?? [],
		initialFormValues,
	};
	const participation = peekOwningParticipation();
	const children = engine
		? renderArrayContent({
				config: arrayConfig,
				arrayState: () => renderedState(arrayConfig),
				rows: createState<readonly ArrayRow[]>(
					arrayConfig.ssrRowIds.map((id, index) => ({ id, index, config: arrayConfig, engine })),
				),
				initialValues: () => initialValues,
				renderValues: initialValues,
				fieldErrors: peekOwningFieldErrors(),
				derived: peekOwningDerivedReader(),
				participation: () => participation,
				rowIds: peekOwningRowIds(),
			})
		: null;

	return (
		<fieldset
			classes={['se-form-field', fieldHost.className, 'se-form-array-field', fieldConfig.className]}
			aria-label={fieldConfig.label ? undefined : fieldConfig.name}
			data-se-theme={fieldHost.themeId}
			style={fieldHost.style}
			{...getAppearanceAttributes(fieldConfig.appearance)}
		>
			{fieldConfig.label ? (
				<legend class="se-form-array-field__label">
					{fieldConfig.label}
					<RequiredMarker required={isFieldRequired(fieldConfig.rules) || isRenderedRequired(fieldConfig)} />
				</legend>
			) : null}
			{fieldConfig.description ? (
				<p id={arrayDescriptionId(fieldConfig)} class="se-form-array-field__description">
					{fieldConfig.description}
				</p>
			) : null}
			<SeFormArray config={arrayConfig}>{children}</SeFormArray>
		</fieldset>
	);
}

declare global {
	interface HTMLElementTagNameMap {
		'se-form-array': SeFormArray;
	}
}
