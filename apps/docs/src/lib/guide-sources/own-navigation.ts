import { createFormEngine, type FormRuntime } from '@schema-engine/forms';
import { defineFormRecipe } from '@schema-engine/forms/recipes';
import { bareControlsSpec } from '@schema-engine/forms/recipes/built-in';
import { textInput } from './engine';

/** The navigation of this renderer: the one slot of `bare-controls`, drawn with the commands of the runtime. */
export function actions(runtime: FormRuntime): HTMLElement {
	const bar = document.createElement('div');
	const commands = {
		Previous: () => runtime.back(),
		Next: () => runtime.next(),
		Submit: () => runtime.submit(),
	};
	for (const [label, command] of Object.entries(commands)) {
		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = label;
		button.addEventListener('click', () => void command());
		bar.append(button);
	}
	return bar;
}

export const bareControls = defineFormRecipe(bareControlsSpec, { actions });

export const engineWithNavigation = createFormEngine({ elements: [textInput], recipes: [bareControls] });
