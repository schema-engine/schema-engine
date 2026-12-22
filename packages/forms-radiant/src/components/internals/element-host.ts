import { customElement, onUpdated, prop, RadiantElement, state } from '@ecopages/radiant';
import { onContextUpdate } from '@ecopages/radiant/context';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import {
	getElementChildren,
	getValueAtPath,
	isFieldRequired,
	resolveBoundProps,
	type BaseValidationRule,
	type FormRuntime,
} from '@schema-engine/forms';
import { selectFieldState } from '@schema-engine/forms/state-container';
import { formInstanceContext, type FormInstanceContextValue } from '../../contexts/form-instance-context.js';
import { renderInScope } from '../../contexts/form-engine-owner.js';
import { resolveFormEngine } from '../../contexts/resolve-form-engine.js';
import { followWhileConnected } from '../../lib/follow-while-connected.js';
import { constraintsFromParticipation } from '../../lib/participation-snapshot.js';
import {
	applyElementOverlay,
	ELEMENT_HOST_TAG,
	LIVE_ELEMENT_HOST_TAG,
	withFormState,
	type ElementOverlay,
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
 * make the Radiant server bridge drop the attribute whenever the prop is false.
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
		if (!runtime) return;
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

/** The results an element's resolved props read, by bound key. */
interface BoundRead {
	readonly derived?: object;
}

const sameGiven = (left: Given, right: Given): boolean =>
	(Object.keys(right) as (keyof Given)[]).every((key) => Object.is(left[key], right[key]));

/** The children of an element or a step, as the config holds them. */
const childrenOf = (around: object): readonly object[] =>
	(getElementChildren(around) as readonly object[] | undefined) ?? [];

/** Every element inside `around`, each before its own children. */
const elementsIn = (around: object): readonly object[] =>
	childrenOf(around).flatMap((element) => [element, ...elementsIn(element)]);

/**
 * The host of an element that binds a prop or its default to a derivation, or of a static whose disabled or required
 * state can change, which renders it again when what it was given changes, and shows or hides it as {@link ElementHost}
 * does.
 *
 * @remarks
 * The server prints the element with the props the results it holds give, as children of the host, and the host keeps
 * those nodes until the runtime gives it other props. It recovers the element as the form's config wrote it, from the
 * runtime, by its `id`, or by its place in the config when it has none, since a config can hold what attributes cannot
 * (a function, a class instance, a bigint); the attributes carry only what the renderer added to it. It follows the
 * runtime's container and the runtime, since an answer that settles changes no snapshot of the container.
 *
 * The element is rendered again only when what it was given changes: the props its results give, the state the form
 * holds for it, or the value of its field. So a host that moves in the document keeps its nodes. A static that reads no
 * result was printed with what it resolves to now, so while the host shows what the view printed it compares with the
 * state of that print. What the results were in that print is in no attribute, so an element that reads one is rendered
 * once when its host first has a runtime.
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
	/** What the renderer added, read from {@link overlayJson} when the element is looked for. */
	private overlay: ElementOverlay = { set: {}, unset: [] };
	private given?: Given;

	@onUpdated(['elementId', 'overlayJson', 'fieldPath'])
	onElement(): void {
		this.authored = undefined;
		this.given = undefined;
		this.apply();
	}

	protected override observe(runtime: FormRuntime): () => void {
		this.authored = undefined;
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
		if (this.authored === undefined) {
			if (this.overlayJson) this.overlay = JSON.parse(this.overlayJson);
			this.authored = this.findAuthored(runtime);
		}
		const { authored } = this;
		if (!authored) return;
		const resolved = resolveBoundProps(engine, authored, runtime.getDerived);
		const { values, participation } = runtime.container.getSnapshot();
		const { rules } = authored as { readonly rules?: ReadonlyArray<BaseValidationRule> };
		const state = constraintsFromParticipation(participation, fieldPath, isFieldRequired(rules));
		const kind = engine.elements.get(String(authored.$type))?.kind;
		const { printed } = this.overlay;
		const reads = Object.keys((resolved as BoundRead).derived ?? {}).length > 0;
		if (this.props === undefined && printed && kind === 'static' && !reads) {
			this.given = { resolved, ...printed, value: undefined };
		}
		const given: Given = {
			resolved,
			disabled: state.shouldDisable,
			required: state.isRequired,
			value: kind === 'input' ? getValueAtPath(values, fieldPath) : undefined,
		};
		if (this.given && sameGiven(this.given, given)) return;
		this.given = given;
		this.props = withFormState(applyElementOverlay(resolved, this.overlay), state);
	}

	/** The element as the form's config wrote it, `null` when the config holds no such element. */
	private findAuthored({ config }: FormRuntime): Readonly<Record<string, unknown>> | null {
		const { elementId } = this;
		const found = elementId
			? config.steps
					.flatMap(elementsIn)
					.find((element) => (element as { readonly id?: unknown }).id === elementId)
			: this.overlay.place?.at
					?.split('.')
					.reduce<object | undefined>((around, index) => around && childrenOf(around)[Number(index)], {
						elements: config.steps,
					});
		return (found as Readonly<Record<string, unknown>> | undefined) ?? null;
	}

	override render(): JsxRenderable {
		const { props, authored, runtime } = this;
		const engine = resolveFormEngine(this);
		const registration = authored && engine?.elements.get(String(authored.$type));
		if (props === undefined || !registration || !engine || !runtime) return this.slotted;
		const { values, rowIds, participation } = runtime.container.getSnapshot();
		const rendered =
			registration.kind === 'input'
				? { ...(props as object), defaultValue: getValueAtPath(values, this.fieldPath) }
				: props;
		return renderInScope(
			{
				engine,
				values,
				initialValues: values,
				rowIds,
				participation,
				place: { stateful: false, ...this.overlay.place, elements: childrenOf(authored) },
			},
			() => registration.render(rendered as never) as JsxRenderable,
		);
	}
}

declare global {
	interface HTMLElementTagNameMap {
		[ELEMENT_HOST_TAG]: ElementHost;
		[LIVE_ELEMENT_HOST_TAG]: LiveElementHost;
	}
}
