import { customElement, onUpdated, prop, RadiantElement } from '@ecopages/radiant';
import { onContextUpdate } from '@ecopages/radiant/context';
import type { JSX_PROPS } from '@ecopages/jsx';
import type { FormRuntime } from '@schema-engine/forms';
import { selectFieldState } from '@schema-engine/forms/state-container';
import { formInstanceContext, type FormInstanceContextValue } from '../../contexts/form-instance-context.js';

/**
 * Shows or hides one element as the form's constraints say.
 *
 * @remarks
 * The state is the container's: `selectFieldState` at this host's path says whether the element is hidden, from
 * the one ordered evaluation of the form's constraints, with the constraints of the containers around it folded
 * in. So the host evaluates nothing itself, and it agrees with validation and with the other renderer. The
 * fields inside read their own `disabled` and `required` the same way. The view passes whether the element is hidden as the plain `hidden`
 * attribute, which is the one source of truth until the instance has a container: the host writes the native
 * `hidden` property and declares no binding for it, because a `@bindTo` on `hidden` would make the Radiant server
 * bridge drop the attribute whenever the prop is false.
 *
 * @element se-constraint
 */
@customElement('se-constraint')
export class ConstraintElement extends RadiantElement {
	declare readonly [JSX_PROPS]?: {
		'data-se-constraint-field': string;
		hidden?: boolean;
	};

	/** Rendered path of the constrained element, which the container's state is read at. */
	@prop({ type: String, attribute: 'data-se-constraint-field' }) fieldPath = '';

	protected runtime?: FormRuntime;
	private stopObserving?: () => void;

	@onContextUpdate({
		context: formInstanceContext,
		select: (instance: FormInstanceContextValue | undefined) => instance?.runtime,
		requestUpdate: false,
	})
	onRuntime(runtime: FormRuntime | undefined): void {
		if (runtime === this.runtime) return;
		this.stopObserving?.();
		this.stopObserving = undefined;
		this.runtime = runtime;
		if (runtime) this.stopObserving = this.observe(runtime);
		this.apply();
	}

	/** Calls `apply` whenever the runtime's container changes. */
	protected observe(runtime: FormRuntime): () => void {
		return runtime.container.subscribe(() => this.apply());
	}

	override disconnectedCallback(): void {
		this.stopObserving?.();
		this.stopObserving = undefined;
		this.runtime = undefined;
		super.disconnectedCallback();
	}

	@onUpdated(['fieldPath'])
	onFieldPath(): void {
		this.apply();
	}

	protected apply(): void {
		const { runtime, fieldPath } = this;
		if (!runtime) return;
		const { hidden } = selectFieldState(runtime.container.getSnapshot(), fieldPath);
		this.hidden = hidden;
	}
}
