import {
	createFormEngine,
	type FormRuntime,
	type NormalizedFormConfig,
	type RecipeRegistry,
} from '@schema-engine/forms';
import { createViewNavigation, defineFormRecipe, getViewRecipe } from '@schema-engine/forms/recipes';
import { bareControlsSpec } from '@schema-engine/forms/recipes/built-in';
import { textInput } from './engine';

/** The navigation of this renderer: the one slot of `bare-controls`, drawn with the commands of the runtime. */
export function actions(runtime: FormRuntime): { element: HTMLElement; stop: () => void } {
	const element = document.createElement('div');
	const handlers = new AbortController();
	const draw = (label: string, command: () => unknown) => {
		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = label;
		button.addEventListener('click', () => void command(), { signal: handlers.signal });
		element.append(button);
		return button;
	};
	const previous = draw('Previous', () => runtime.back());
	const next = draw('Next', () => runtime.next());
	draw('Submit', () => runtime.submit());

	const update = () => {
		const { current, steps } = runtime.getSnapshot();
		const navigation = createViewNavigation(steps, current, runtime);
		previous.disabled = !navigation.canGoPrevious;
		next.disabled = !navigation.canGoNext;
	};
	update();
	const unsubscribe = runtime.subscribe(update);
	return {
		element,
		stop: () => {
			handlers.abort();
			unsubscribe();
		},
	};
}

export const bareControls = defineFormRecipe(bareControlsSpec, { actions });

export const engineWithNavigation = createFormEngine({ elements: [textInput], recipes: [bareControls] });

/**
 * Mounts the navigation of the recipe that the form's `view` selects, and returns the function that removes it.
 *
 * @remarks
 * Each call draws its own bar, independent of the others, so stop the first before mounting again into the same root.
 * `validateForm` has put the normalized `view` on a multi-step form, so `getViewRecipe` finds the recipe registered
 * under its `$type`. The engine keeps a recipe's `render` as `unknown`, since each renderer binds its own shape, so
 * the renderer that bound `{ actions }` reads it back as that.
 */
export function mountNavigation(
	engine: { readonly recipes: RecipeRegistry },
	config: NormalizedFormConfig,
	runtime: FormRuntime,
	root: HTMLElement,
): () => void {
	const render = getViewRecipe(engine, config)?.render as { actions: typeof actions } | undefined;
	if (!render) return () => {};
	const navigation = render.actions(runtime);
	root.append(navigation.element);
	return () => {
		navigation.stop();
		navigation.element.remove();
	};
}
