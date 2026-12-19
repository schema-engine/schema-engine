import { customElement, prop, state } from '@ecopages/radiant';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { getElementChildren, getValueAtPath, resolveBoundProps, type FormRuntime } from '@schema-engine/forms';
import { selectFieldTakesPart } from '@schema-engine/forms/state-container';
import { resolveFormEngine } from '../../contexts/resolve-form-engine.js';
import { applyBoundOverlay, BOUND_ELEMENT_TAG, noDerived, type BoundOverlay } from './bound-props.js';
import {
	renderWithConstraintValues,
	renderWithInitialValues,
	renderWithOwningFormEngine,
	renderWithParticipation,
	renderWithRowIds,
} from '../../contexts/form-engine-owner.js';
import { ConstraintElement } from './constraint-element.js';

/** The element of the form's config that has `id`, among `elements` and the children of each. */
function findElement(elements: readonly object[], id: string): Readonly<Record<string, unknown>> | undefined {
	for (const element of elements) {
		if ('id' in element && element.id === id) return element as Readonly<Record<string, unknown>>;
		const found = findElement((getElementChildren(element) as readonly object[] | undefined) ?? [], id);
		if (found) return found;
	}
	return undefined;
}

/**
 * Renders an element that binds a prop to a derivation, and renders it again when a result it reads changes.
 *
 * @remarks
 * The server prints the element with the props the results it holds give, as children of the host, and the host keeps
 * those nodes until the runtime gives it other props. It recovers the element as the form's config wrote it, from the
 * runtime, by the `id` it carries, since a config can hold what attributes cannot (a function, a class instance, a
 * bigint); the attributes carry only what the renderer added to it. It follows the runtime's container and the
 * runtime, since an answer that settles changes no snapshot of the container.
 *
 * Reading a result asks for it, so a host whose element does not take part (hidden, or in a row that was removed)
 * reads nothing, from its first read on, and keeps the nodes it has: the host stays in the document while it is
 * hidden, and a read there would start again the request that hiding it ended.
 *
 * The render of the element runs in the scopes the first render ran in, rebuilt from the container's snapshot: the
 * engine that owns the form, the values, the row ids and the participation, so the element finds its theme and
 * renders the children it holds as it did. It extends `se-constraint`, which every form holds, to follow the runtime
 * with it, but never hides itself: the host of the constraint around it does.
 *
 * A field is rendered again with the value the container holds as its `defaultValue`, not the start value the first
 * render had: a control takes the value of each render, so the start value would replace what the user chose since, and
 * a submission would read it back into the form.
 *
 * @element se-bound
 */
@customElement(BOUND_ELEMENT_TAG)
export class SeBoundElement extends ConstraintElement {
	declare readonly [JSX_PROPS]?: {
		'data-se-constraint-field': string;
		'data-se-bound-id': string;
		'data-se-bound-overlay': string;
	};

	/** The `id` the element has in the form's config. */
	@prop({ type: String, attribute: 'data-se-bound-id' }) elementId = '';

	/** What the renderer added to the element's props, as JSON. */
	@prop({ type: String, attribute: 'data-se-bound-overlay' }) overlayJson = '';

	@state private props?: unknown;
	private authored?: Readonly<Record<string, unknown>>;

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
		const { runtime, elementId } = this;
		const engine = resolveFormEngine(this);
		if (!runtime || !engine || !elementId) return;
		if (!selectFieldTakesPart(runtime.container.getSnapshot(), this.fieldPath)) return;
		this.authored ??= findElement(
			runtime.config.steps.flatMap((step) => step.elements),
			elementId,
		);
		if (!this.authored) return;
		const overlay: BoundOverlay = this.overlayJson ? JSON.parse(this.overlayJson) : { set: {}, unset: [] };
		this.props = applyBoundOverlay(
			resolveBoundProps(engine, this.authored, runtime.getDerived ?? noDerived),
			overlay,
		);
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
		[BOUND_ELEMENT_TAG]: SeBoundElement;
	}
}
