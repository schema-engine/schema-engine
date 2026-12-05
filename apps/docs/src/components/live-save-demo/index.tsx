import { eco } from '@ecopages/core';
import type { JsxRenderable } from '@ecopages/jsx';
import { RuiButton } from '@ecopages/radiant-ui/button';
import './live-save-demo.css';

/** The forms of the Live save example, by the name its page gives them. */
export type LiveSaveFormName = 'draft' | 'profile' | 'signup';

/**
 * One form of the Live save example, running in the visitor's browser, with the log of what it sent under it.
 *
 * @remarks
 * The server renders only the frame. `live-save-demo.script.tsx` renders the form from the example's own files, against
 * their mock server, once the page has loaded, and writes each request and trigger into the log. The signup form also gets a
 * button that removes the form from the page and one that puts it back, which is how a visitor makes `form_unmount` run.
 */
export const LiveSaveDemo = eco.component<{ form: LiveSaveFormName }, JsxRenderable>({
	dependencies: {
		scripts: ['./live-save-demo.script.tsx'],
	},
	render: ({ form }) => (
		<div class="live-save-demo not-prose unstyled" data-live-save={form}>
			<div class="live-save-demo__form docs-demo-stage" data-stage />
			{form === 'signup' ? (
				<div class="live-save-demo__tools">
					<RuiButton type="button" variant="outline" size="sm" data-toggle-form>
						Remove the form
					</RuiButton>
				</div>
			) : null}
			<ol class="live-save-demo__log" data-log aria-label="What the form sent, in order" />
		</div>
	),
});
