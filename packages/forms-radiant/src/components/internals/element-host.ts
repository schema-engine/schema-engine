import { customElement, onUpdated, prop, RadiantElement, state } from '@ecopages/radiant';
import { onContextUpdate } from '@ecopages/radiant/context';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import {
	getElementChildren,
	getValueAtPath,
	isFieldRequired,
	resolveBoundProps,
	type BaseValidationRule,
	type FormEngineRuntime as CoreFormEngine,
	type FormRuntime,
} from '@schema-engine/forms';
import { selectFieldState } from '@schema-engine/forms/state-container';
import { formInstanceContext, type FormInstanceContextValue } from '../../contexts/form-instance-context.js';
import {
	renderWithConstraintValues,
	renderWithInitialValues,
	renderWithOwningFormEngine,
	renderWithParticipation,
	renderWithRowIds,
} from '../../contexts/form-engine-owner.js';
import { resolveFormEngine } from '../../contexts/resolve-form-engine.js';
import { followWhileConnected } from '../../lib/follow-while-connected.js';
import { constraintsFromParticipation } from '../../lib/participation-snapshot.js';
import {
	applyBoundOverlay,
	ELEMENT_HOST_TAG,
	LIVE_ELEMENT_HOST_TAG,
	noDerived,
	withFormState,
	type BoundOverlay,
} from './element-overlay.js';

/**
 * The host the renderer prints around a constrained element, which shows or hides it as the form's constraints say.
 *
 * @remarks
 * The host has no box (`display: contents`, `se-grid-contents`), so the element the registration renders is the only box
 * on the grid. It owns visibility alone: the element applies its own `grid` config, and its fields and arrays follow
 * their disabled and required state themselves. It has no `render()`, so its children stay plain DOM.
 *
 * The state is the container's: `selectFieldState` at this host's path says whether the element is hidden, from the one
 * ordered evaluation of the form's constraints, with the constraints of the containers around it folded in. So the host
 * evaluates nothing itself, and it agrees with validation and with the other renderer. The view passes whether the
 * element is hidden as the plain `hidden` attribute, which is the one source of truth until the instance has a container:
 * the host writes the native `hidden` property and declares no binding for it, because a `@bindTo` on `hidden` would
 * make the Radiant server bridge drop the attribute whenever the prop is false. A host with no path has no state to
 * read, so it leaves `hidden` as printed.
 *
 * @element se-element
 */
@customElement(ELEMENT_HOST_TAG)
export class ElementHost extends RadiantElement {
	declare readonly [JSX_PROPS]?: {
		'data-se-element-path': string;
		hidden?: boolean;
	};

	/** The rendered path of the element, which the container's state is read at. */
	@prop({ type: String, attribute: 'data-se-element-path' }) fieldPath = '';

	protected runtime?: FormRuntime;
	private readonly followRuntime = followWhileConnected<FormRuntime>(this, (runtime) => {
		const stop = this.observe(runtime);
		this.apply();
		return stop;
	});

	@onContextUpdate({
		context: formInstanceContext,
		select: (instance: FormInstanceContextValue | undefined) => instance?.runtime,
		requestUpdate: false,
	})
	onRuntime(runtime: FormRuntime | undefined): void {
		this.runtime = runtime;
		this.followRuntime(runtime);
	}

	/** Calls `apply` whenever the runtime's container changes. */
	protected observe(runtime: FormRuntime): () => void {
		return runtime.container.subscribe(() => this.apply());
	}

	@onUpdated(['fieldPath'])
	onFieldPath(): void {
		this.apply();
	}

	protected apply(): void {
		const { runtime, fieldPath } = this;
		if (!runtime || !fieldPath) return;
		this.hidden = selectFieldState(runtime.container.getSnapshot(), fieldPath).hidden;
	}
}

/** What a host last rendered its element with, compared by identity to tell whether to render it again. */
interface Given {
	/** The element as the derivation results give it, which is the same object while no result it reads has changed. */
	readonly resolved: unknown;
	readonly disabled: boolean;
	readonly required: boolean;
	/** The value of a field, which its control takes at each render. */
	readonly value: unknown;
}

const sameGiven = (left: Given, right: Given): boolean =>
	(Object.keys(right) as (keyof Given)[]).every((key) => Object.is(left[key], right[key]));

/**
 * The elements among `elements` and the children of each that `matches`, which is given the path of an element that has
 * a name.
 */
function findElements(
	elements: readonly object[],
	matches: (element: Readonly<Record<string, unknown>>, path: string | undefined) => boolean,
	scope = '',
): ReadonlyArray<Readonly<Record<string, unknown>>> {
	return (elements as ReadonlyArray<Readonly<Record<string, unknown>>>).flatMap((element) => {
		const name = typeof element.name === 'string' && element.name ? element.name : undefined;
		const path = name && (scope ? `${scope}.${name}` : name);
		const children = (getElementChildren(element) as readonly object[] | undefined) ?? [];
		return [...(matches(element, path) ? [element] : []), ...findElements(children, matches, path ?? scope)];
	});
}

/**
 * The host of an element that binds a prop or its default to a derivation, which renders it again when what it was given
 * changes, and shows or hides it as {@link ElementHost} does.
 *
 * @remarks
 * The server prints the element with the props the results it holds give, as children of the host, and the host keeps
 * those nodes until the runtime gives it other props. It recovers the element as the form's config wrote it, from the
 * runtime, by the `id` it carries (a field with a bound default and no `id`, by its path), since a config can hold what
 * attributes cannot (a function, a class instance, a bigint); the attributes carry only what the renderer added to it. It follows the runtime's container and the
 * runtime, since an answer that settles changes no snapshot of the container.
 *
 * The element is rendered again only when what it was given changes: the props its results give, the state the form
 * holds for it, or the value of its field.
 *
 * A host reads its results whether or not its element takes part: the runtime starts nothing the form does not want
 * (see `FormRuntime.getDerived`), so the read of a hidden host, which stays in the document, asks for nothing.
 *
 * The render of the element runs in the scopes the first render ran in, rebuilt from the container's snapshot: the
 * engine that owns the form, the values, the row ids and the participation, so the element finds its theme and
 * renders the children it holds as it did.
 *
 * The element is rendered disabled and required as the form's state says at that render, on top of what the config wrote
 * and a container passed down, so it says so also while a constraint disables or requires it.
 *
 * A field is rendered again with the value the container holds as its `defaultValue`, not the start value the first
 * render had: a control takes the value of each render, so the start value would replace what the user chose since, and
 * a submission would read it back into the form.
 *
 * @element se-live-element
 */
@customElement(LIVE_ELEMENT_HOST_TAG)
export class LiveElementHost extends ElementHost {
	declare readonly [JSX_PROPS]?: {
		'data-se-element-path': string;
		'data-se-element-id': string;
		'data-se-element-overlay': string;
		hidden?: boolean;
	};

	/** The `id` the element has in the form's config. */
	@prop({ type: String, attribute: 'data-se-element-id' }) elementId = '';

	/** What the renderer added to the element's props, as JSON. */
	@prop({ type: String, attribute: 'data-se-element-overlay' }) overlayJson = '';

	@state private props?: unknown;
	/** The element as the config wrote it, `null` once it was looked for and not found, until then `undefined`. */
	private authored?: Readonly<Record<string, unknown>> | null;
	private given?: Given;
	private parsedOverlay?: { readonly json: string; readonly overlay: BoundOverlay };

	@onUpdated(['elementId', 'overlayJson', 'fieldPath'])
	onElement(): void {
		this.forgetElement();
		this.apply();
	}

	private forgetElement(): void {
		this.authored = undefined;
		this.given = undefined;
	}

	/** The overlay attribute, read once for each value it has. */
	private get overlay(): BoundOverlay {
		if (this.parsedOverlay?.json !== this.overlayJson) {
			const overlay: BoundOverlay = this.overlayJson ? JSON.parse(this.overlayJson) : { set: {}, unset: [] };
			this.parsedOverlay = { json: this.overlayJson, overlay };
		}
		return this.parsedOverlay.overlay;
	}

	protected override observe(runtime: FormRuntime): () => void {
		this.forgetElement();
		const stopContainer = super.observe(runtime);
		const stopRuntime = runtime.subscribe(() => this.apply());
		return () => {
			stopContainer();
			stopRuntime();
		};
	}

	protected override apply(): void {
		super.apply();
		const { runtime, fieldPath } = this;
		const engine = resolveFormEngine(this);
		if (!runtime || !engine) return;
		if (this.authored === undefined) this.authored = this.findAuthored(runtime, engine);
		const { authored } = this;
		if (!authored) return;
		const resolved = resolveBoundProps(engine, authored, runtime.getDerived);
		const { values, participation } = runtime.container.getSnapshot();
		const { rules } = authored as { readonly rules?: ReadonlyArray<BaseValidationRule> };
		const state = constraintsFromParticipation(participation, fieldPath, isFieldRequired(rules));
		const given: Given = {
			resolved,
			disabled: state.shouldDisable,
			required: state.isRequired,
			value:
				engine.elements.get(String(authored.$type))?.kind === 'input'
					? getValueAtPath(values, fieldPath)
					: undefined,
		};
		if (this.given && sameGiven(this.given, given)) return;
		this.given = given;
		this.props = withFormState(applyBoundOverlay(resolved, this.overlay), state);
	}

	/**
	 * The element as the form's config wrote it.
	 *
	 * @remarks A field with a bound default and no `id` is found by its path among the elements of the step around the
	 * host. Several at one path there are told apart by their order, which their hosts print in. `null` says the config
	 * holds no such element, so it is not looked for again; `undefined` that the document does not tell them apart yet.
	 */
	private findAuthored(
		runtime: FormRuntime,
		engine: CoreFormEngine,
	): Readonly<Record<string, unknown>> | null | undefined {
		const { elementId, fieldPath } = this;
		const { steps } = runtime.config;
		if (elementId) {
			return (
				findElements(
					steps.flatMap((step) => step.elements),
					(element) => element.id === elementId,
				)[0] ?? null
			);
		}
		const around = this.closest('[data-se-step]');
		const found = findElements(
			steps
				.filter((step) => !around || step.id === around.getAttribute('data-se-step'))
				.flatMap((step) => step.elements),
			(element, path) =>
				!element.id && path === fieldPath && resolveBoundProps(engine, element, noDerived) !== element,
		);
		if (found.length <= 1) return found[0] ?? null;
		const hosts = [...(around?.querySelectorAll(LIVE_ELEMENT_HOST_TAG) ?? [])].filter(
			(host) =>
				host.getAttribute('data-se-element-path') === fieldPath && !host.getAttribute('data-se-element-id'),
		);
		return hosts.length === found.length ? found[hosts.indexOf(this)] : undefined;
	}

	override render(): JsxRenderable {
		const { props, authored, runtime } = this;
		const engine = resolveFormEngine(this);
		const registration = authored && engine?.elements.get(String(authored.$type));
		if (props === undefined || !registration || !engine || !runtime) return this.slotted;
		const { values, rowIds, participation } = runtime.container.getSnapshot();
		const rendered = this.fieldPath
			? { ...(props as object), defaultValue: getValueAtPath(values, this.fieldPath) }
			: props;
		return renderWithConstraintValues(values, () =>
			renderWithInitialValues(values, () =>
				renderWithRowIds(rowIds, () =>
					renderWithParticipation(participation, () =>
						renderWithOwningFormEngine(
							engine,
							() => registration.render(rendered as never) as JsxRenderable,
						),
					),
				),
			),
		);
	}
}

declare global {
	interface HTMLElementTagNameMap {
		[ELEMENT_HOST_TAG]: ElementHost;
		[LIVE_ELEMENT_HOST_TAG]: LiveElementHost;
	}
}
