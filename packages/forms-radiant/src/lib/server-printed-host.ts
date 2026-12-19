import { RadiantElement } from '@ecopages/radiant';

/**
 * A form host whose server-rendered markup a visitor can act on before the scripts load.
 *
 * @remarks
 * The first render writes the value the server printed over the controls, and the form writes the config's default
 * over a control it does not know to be edited. So on the first connect over server markup, the only one that finds
 * `data-radiant-ssr`, the host reads what the visitor changed before it renders, then puts it back once rendered and
 * announces it as the change of a user, which the form keeps. It cannot be put back sooner: a property written before
 * a Radiant element's first connect is lost. A read-only field has put its inputs back by then, as a parent connects
 * first, so there is nothing to read.
 */
export abstract class ServerPrintedHost extends RadiantElement {
	override connectedCallback(): void {
		const keep = this.hasAttribute('data-radiant-ssr') ? this.takeEarlierChange() : undefined;
		super.connectedCallback();
		if (keep) void this.updateComplete.then(keep);
	}

	/**
	 * Reads, before the first render, what the visitor changed in the server-rendered controls.
	 *
	 * @returns What puts the change back into the rendered host and announces it, or `undefined` when they changed
	 * nothing.
	 */
	protected abstract takeEarlierChange(): (() => void) | undefined;
}
