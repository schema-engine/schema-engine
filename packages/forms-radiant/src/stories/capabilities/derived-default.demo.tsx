import { customElement, RadiantElement, state } from '@ecopages/radiant';
import { effect } from '@ecopages/signals';
import { FormController } from '@/adapters/radiant/controller/index.js';

/** The fields the visitor has edited, and a button that gives the form its suggestions back. */
@customElement('se-suggestion-controls')
export class SuggestionControlsElement extends RadiantElement {
	@state edited = '';

	private readonly form = new FormController(this);
	private readonly dirty = this.form.select((snapshot) => Object.keys(snapshot.dirty).join(', '));
	private stop?: () => void;

	protected override onConnected(): void {
		this.stop = effect(() => {
			this.edited = this.dirty.get() ?? '';
		});
	}

	override disconnectedCallback(): void {
		this.stop?.();
		super.disconnectedCallback();
	}

	override render() {
		return (
			<>
				<output data-testid="edited-fields">{`Edited: ${this.edited || 'nothing'}`}</output>
				<button type="button" on:click={() => this.form.container?.reset()}>
					Reset
				</button>
			</>
		);
	}
}

/** The controls, which have to sit inside the form they read. */
export function SuggestionControls() {
	return <se-suggestion-controls></se-suggestion-controls>;
}
