import {
	selectValue,
	type FormFieldSource,
	type FormStateContainer,
	type FormStateSnapshot,
} from '@schema-engine/forms/state-container';
import { loggableError, logger } from '../../lib/logger.js';
import {
	controlMatches,
	isNativeControl,
	lacksOption,
	readControl,
	readNativeFact,
	sameValue,
	writeControl,
	type NativeControl,
} from './native-control.js';

/**
 * Who owns the value of a control. An uncontrolled control keeps its own value, which the registry reads and
 * writes back, and `rendered` is the value React gave it when the field rendered, as `options` are the options the field
 * had then. A controlled control is rendered by a component from the container's value, and the registry only reads its
 * validity.
 */
export type FieldBinding =
	| { readonly mode: 'controlled' }
	| { readonly mode: 'uncontrolled'; readonly rendered: unknown; readonly options?: unknown };

/**
 * What a field tells its application about a visit, its `onFocus` and `onBlur` options, which the registry calls after the form has heard, and how the registry moves focus into the field.
 *
 * @remarks The object is the field's identity: one per field, the same while the field's path changes with its row, so the registry follows the field to its new path.
 */
export interface FieldVisitListener {
	onFocus: () => void;
	onBlur: () => void;
	/** Moves focus into the field, whose control registered with `element`. */
	focus: (element: HTMLElement) => void;
}

/**
 * The controls of a form by field path, which `setFocus` and a failed submit move focus to, and the only
 * module that reads a native control, writes it back and reports what the browser says about it.
 *
 * @remarks One registry lasts as long as the `<form>` does, whatever containers the form goes through.
 */
export interface FieldRegistry {
	/**
	 * Moves the mounted controls from the container the registry has to `next`, which replaced it.
	 *
	 * @remarks
	 * It runs in the commit that brings the new config, once the controls of the fields that are gone have left and before
	 * any new one registers. The new container decides the values, so a control that shows another one, as after a changed
	 * default, is written; one that already agrees is left alone, with its caret and its composition. Focus did not leave
	 * the field it is in, so the visit goes on, which `next` started in, and its application hears nothing. Each field reports the validity of its control
	 * itself, since the new container renders it. The same container again does nothing.
	 */
	connect(next: FormStateContainer): void;
	/**
	 * The visit that is open, another object for each: what a render that made a new runtime compares, since a visit can move with no change of the values.
	 */
	openVisit(): object | undefined;
	/**
	 * Starts listening to `document` for the form, its `focusin` and the `pointerdown`, `click`, `keydown` and window `blur` that settle a press; returns the function that stops them.
	 *
	 * @remarks
	 * It is installed when the form mounts, before any focus, so the first focus of a form whose React root is
	 * the document itself is settled too: a listener added during the dispatch of an event on the document is
	 * not run for that event. A field that already holds focus when the form mounts (an `autoFocus` control,
	 * focused while React committed) is entered then, since no event of it will be heard, unless the container already
	 * has that visit, which the application then is not told of again. Stopping drops the open visit without telling
	 * the form or its fields, which are gone with it. Calling it again for the same registry
	 * replaces the earlier listening, so a mount that StrictMode repeats is safe.
	 */
	mount(document: Document): () => void;
	/**
	 * Says that the field `listener` identifies is mounted; returns the function that says it is gone.
	 *
	 * @remarks
	 * The field's life is the one thing that decides whether a visit survives an unmount: its controls come and go with the widget's
	 * own markup, and a widget need not forward the field's `ref` at all. When a field with the open visit is gone, the container is
	 * told it was left after the commit that removed it, unless the field mounted again in that commit (StrictMode, or a move with
	 * its row). The field's application is not told, since the field is gone with its handlers.
	 */
	mountField(listener: FieldVisitListener): () => void;
	/**
	 * Records a control of `path`, of the field that `listener` identifies; returns the function that removes that control.
	 *
	 * @remarks
	 * An uncontrolled native control that registers for the first time and differs from the value React rendered it with was
	 * changed by the user before the form hydrated, so the container takes what it shows. One that still shows what React
	 * rendered, or that registered before (React hid it and showed it again), takes the container's value instead, which is newer when the control is a new element of a
	 * field that has been edited since. Every native control reports its validity on attach and withdraws it
	 * when it leaves, unless another control of the path remains.
	 */
	register(path: string, element: HTMLElement, binding: FieldBinding, listener: FieldVisitListener): () => void;
	/** Writes what the user did to `element`, a control of a field with `options`, into the container and reports its validity. */
	change(path: string, element: HTMLElement, options?: unknown): void;
	/**
	 * Says that the focus event `event` was heard by the field at `path`, and that the field is where focus is now.
	 *
	 * @remarks
	 * The registry is the one owner of which field React is in, so a field never decides on its own whether it
	 * was entered or left. `event` is the native `focusin` React handled, and the registry settles it when it
	 * reaches the document, or the shadow root of the field when that is where it stops (a move between two elements of one
	 * shadow root is retargeted to the same host on both sides, so the event is never dispatched to the document), after every
	 * field it bubbled through has claimed it: an event nobody claimed went to
	 * an element that is no field's. A move to another field leaves the one before (`blur`, and the field's
	 * `onBlur`) and then enters the next (`focus`, `onFocus`), so the form always hears them in that order. The
	 * source of the focus is `'program'` while the registry itself is moving focus (`focus`, `focusFirst`,
	 * `focusWithin`), and `'user'` otherwise. An event that is not about the element focused when it reaches the
	 * document is stale, as when an ancestor's `onFocus` moved focus on before the event got there, and settles
	 * nothing.
	 */
	claim(path: string, event: Event, listener: FieldVisitListener): void;
	/**
	 * Says that focus left an element of the field at `path`, as the field's blur event `event` reports it; `root` is the element that holds the field's controls.
	 *
	 * @remarks
	 * A window or tab focus loss is not a leave: a `focusout` with no `relatedTarget` while its target is still the document's
	 * active element is the browser telling the element the window lost focus, so the visit goes on and coming back is no second
	 * focus. Any other event with no `relatedTarget`, whose target is no longer active, is focus going nowhere.
	 *
	 * A next element that is none, the body or outside the document ends the visit at once, unless the user is pressing inside the field's
	 * `root` or on a label whose control is inside it: the browser moves focus to nothing on the press and, for a label, back to the control
	 * when its click is handled, so the leave waits for the press to settle (one task after its click, or at the next `pointerdown`,
	 * `keydown`, `focusin` or window blur) and is dropped if focus comes back to the field. Any other element
	 * receives a `focusin` that decides whether it is still the field's, so the visit is left to that event: a
	 * move between two controls of the field, or into a popup it renders in a portal, is not a blur. A blur
	 * the form never heard the focus of, as when a control took focus before the form hydrated, is still a visit
	 * the form learns the end of.
	 */
	release(path: string, event: FocusEvent, listener: FieldVisitListener, root: Element): void;
	/** Reports the validity of the native controls of `path`. */
	reportNative(path: string): void;
	/** Whether something is registered for `path`, and whether any of it is an input, select or textarea. */
	inspect(path: string): { registered: boolean; native: boolean };
	/**
	 * Moves focus to the control of the field at `path`.
	 *
	 * @remarks Here and in `focusFirst` and `focusWithin`, a field with a `focus` option is focused by it, and its registered element only places it in document order, so that element need not take focus.
	 */
	focus(path: string): void;
	/** Focuses the first control, in document order, of the fields at `paths` or below them, so an error on an array reaches its rows. */
	focusFirst(paths: readonly string[]): void;
	/** Focuses the first control, in document order, of the field at `path` or below it. */
	focusWithin(path: string): void;
}

interface Registration {
	readonly element: HTMLElement;
	readonly binding: FieldBinding;
	readonly listener: FieldVisitListener;
	/** The identity of the path the control registered at, which names its row until React registers it again under the path a row operation gave it. */
	readonly identity: string;
}

/**
 * The field React is in, and whether the form has heard it: a blur can be the first the form hears of a visit that began before it hydrated.
 *
 * @remarks
 * `path` is where the field is now: the field reports it with each event it hears, since a row operation by code moves the field with its row.
 * A visit the form heard follows the form's: it is over once the container has no visit, which a reset or a row operation that
 * removes the field's row ends without any blur. `confirmed` is whether the container's visit has been seen open, since a `focus`
 * issued from a listener opens it only when the delivery it came from is over.
 */
interface Visit {
	path: string;
	/** `path` with each row named by its id, which a row keeps when it moves. */
	identity: string;
	/** What the field's last native control said of the value, when that control left during the visit: the container no longer holds it by the time an unmount commits the visit. */
	left?: NonNullable<ReturnType<typeof readFactSafely>>;
	readonly listener: FieldVisitListener;
	readonly entered: boolean;
	confirmed: boolean;
}

/**
 * The element that is focused in the tree `node` belongs to, which is the shadow root's when the node is in one.
 *
 * @remarks `document.activeElement` is the shadow host there, so comparing a target with it never says the window lost focus.
 */
function activeIn(node: Node): Element | null {
	const root = node.getRootNode();
	return isDocument(root) || isShadowRoot(root) ? root.activeElement : null;
}

/** Whether `target` is the focused element of the tree it is in, which is the shadow root's when it is in one. */
function isActive(target: EventTarget | null): boolean {
	return isNode(target) && activeIn(target) === target;
}

/** Whether `target` is a node, a document or a shadow root, as `nodeType` says and not `instanceof`, which is false for a node of another frame's realm. */
function isNode(target: EventTarget | null): target is Node {
	return target !== null && 'nodeType' in target;
}

function isDocument(target: EventTarget | null): target is Document {
	return isNode(target) && target.nodeType === Node.DOCUMENT_NODE;
}

function isShadowRoot(target: EventTarget | null): target is ShadowRoot {
	return isNode(target) && target.nodeType === Node.DOCUMENT_FRAGMENT_NODE && 'host' in target;
}

function isLabel(target: EventTarget): target is HTMLLabelElement {
	return isNode(target) && target.nodeName === 'LABEL';
}

function firstInDocument(registrations: readonly Registration[]): Registration | undefined {
	return registrations
		.filter(({ element }) => element.isConnected)
		.reduce<Registration | undefined>(
			(first, registration) =>
				first &&
				!(first.element.compareDocumentPosition(registration.element) & Node.DOCUMENT_POSITION_PRECEDING)
					? first
					: registration,
			undefined,
		);
}

function nativeControls(registrations: readonly Registration[]): NativeControl[] {
	return registrations.map(({ element }) => element).filter(isNativeControl);
}

/** The arrays whose rows were added, removed or moved between two snapshots. */
function reshapedArrays(before: FormStateSnapshot['rowIds'], after: FormStateSnapshot['rowIds']): string[] {
	return Object.keys({ ...before, ...after }).filter((array) => before[array] !== after[array]);
}

/** The fact of a control, or none when the browser throws while it is read: the others are still reported. */
function readFactSafely(control: NativeControl, path: string) {
	try {
		return readNativeFact(control);
	} catch (error) {
		logger.error(`Could not read the validity of "${path}":`, loggableError(error));
		return null;
	}
}

/**
 * @remarks
 * A path can have several controls at once: a radio group or a list of checkboxes shares one path, and a
 * row that is replaced has the old control beside the new one until it unmounts. The latest registered one
 * that is still mounted answers for `focus`.
 *
 * One subscription to the container serves every control. On a change it compares each registered
 * uncontrolled path with what its controls show and writes back only the difference, so a control that
 * echoes the user's own change is never touched: that is what keeps the cursor, an IME composition and the
 * text of a number input with `badInput` where they are. A change that adds, removes or moves the rows of
 * an array is not written back below that array: the rows' controls keep their text and register again
 * under their new paths, where they already agree with the container, and writing the old paths would put
 * one row's text into another's control.
 */
export function createFieldRegistry(first: FormStateContainer): FieldRegistry {
	let container = first;
	const controls = new Map<string, Registration[]>();
	let moving = false;
	let visit: Visit | undefined;
	let dropped: FieldVisitListener | undefined;
	let settling: { readonly listener: FieldVisitListener } | undefined;
	/**
	 * The focus a field claimed last.
	 *
	 * @remarks `target` is the element focus went to, as the field heard it: once the event is over, its own target is the shadow host when the element is in a shadow root. `source` is taken while the event is dispatched, the one time the registry knows whether it is moving focus itself, since a focus the form only settles when it mounts is entered after that.
	 */
	let claimed:
		| {
				readonly path: string;
				readonly event: Event;
				readonly listener: FieldVisitListener;
				readonly target: EventTarget | null;
				readonly source: FormFieldSource;
		  }
		| undefined;
	/** The element the focus of the visit is in, as its field heard it. */
	let holding: EventTarget | null = null;
	let listening: Document | undefined;
	/** The press in progress, and the visit whose leave waits for it to settle. */
	let press: { readonly path: readonly EventTarget[]; readonly label: HTMLLabelElement | undefined } | undefined;
	let held: Visit | undefined;
	let clickTimer: ReturnType<typeof setTimeout> | undefined;
	/** The shadow roots a control registered or a focus was claimed in, which hear the `focusin` of a move inside them that never reaches the document. */
	const shadowRoots = new Set<ShadowRoot>();
	let settled: Event | undefined;
	let unsubscribe: (() => void) | undefined;
	let lastRowIds = container.getSnapshot().rowIds;
	/** The fields that are mounted now, by the object that is each one's identity. */
	const mounted = new Set<FieldVisitListener>();
	/** The controls that registered before, whose text is no edit from before the form hydrated. */
	const known = new WeakSet<HTMLElement>();

	const current = (path: string): Registration | undefined => controls.get(path)?.at(-1);
	const within = (path: string): Registration[] =>
		Array.from(controls.keys())
			.filter((key) => key === path || key.startsWith(`${path}.`))
			.flatMap((key) => current(key) ?? []);

	/**
	 * The one way the registry moves focus, so the focus event it causes is reported with the source `'program'`.
	 *
	 * @remarks The browser dispatches the focus events before `focus()` returns, so the flag is up when the field's handler runs. A field's `focus` option is called the same way, so it must move focus before it returns.
	 */
	const moveFocus = (registration: Registration | undefined): void => {
		if (!registration) return;
		const { element, listener } = registration;
		moving = true;
		try {
			listener.focus(element);
		} finally {
			moving = false;
		}
	};

	const reportNative = (path: string, registrations = controls.get(path) ?? []): void => {
		const natives = nativeControls(registrations);
		if (natives.length === 0) return;
		const fact = natives.map((control) => readFactSafely(control, path)).find((candidate) => candidate !== null);
		container.reportNative({ [path]: fact ?? null });
	};

	/**
	 * Moves the visit to the path the container has it at, when that is the row the visit began in by `identity`.
	 *
	 * @remarks A row operation moves the container's visit with its row while the visit here, which only the field's own events update, still names the old path. A leave that waits for something, a press or the focus event of another field, would blur the row that moved there.
	 */
	const followRow = (followed: Visit): void => {
		const focused = container.getFocusedPath();
		if (focused !== undefined && identityOf(focused) === followed.identity) followed.path = focused;
	};

	/**
	 * Ends the visit: reports the validity of the field's controls, then that focus left it, and tells the application.
	 *
	 * @remarks
	 * The controls are the row's by `identity`, not those registered at the path: until React commits a row operation, the path the row moved to still holds the controls of the row that was there.
	 * A field that is no longer mounted, as when another field takes focus in the commit that removed it, is left as `leaveRemoved` leaves it: what its last native control said stays with the visit and is reported around the blur, and its application is not told, since the field is gone with its handlers.
	 */
	const leave = (leaving: Visit): void => {
		if (visit === leaving) {
			followRow(leaving);
			visit = undefined;
		}
		const { path, listener, identity, left } = leaving;
		const gone = !mounted.has(listener);
		if (gone && left) container.reportNative({ [path]: left });
		else {
			reportNative(
				path,
				Array.from(controls.values()).flatMap((registrations) =>
					registrations.filter((registration) => registration.identity === identity),
				),
			);
		}
		container.blur(path);
		if (!gone) listener.onBlur();
		else if (left) container.reportNative({ [path]: null });
	};

	/** Whether the visit is in the field at `path`, by the row the field is in: a row operation gives the old path of the visit's row to another row. */
	const isVisitOf = (path: string): boolean => visit?.identity === identityOf(path);

	/** `path` with each row named by its id, so the same field has the same identity wherever its row moved. */
	const identityOf = (path: string): string => {
		const { rowIds } = container.getSnapshot();
		const segments = path.split('.');
		return segments
			.map((segment, depth) => rowIds[segments.slice(0, depth).join('.')]?.[Number(segment)] ?? segment)
			.join('.');
	};

	const newVisit = (path: string, listener: FieldVisitListener, entered: boolean): Visit => ({
		path,
		identity: identityOf(path),
		listener,
		entered,
		confirmed: false,
	});

	/**
	 * Whether the form has every row the path names: a field of a removed row may still be in the DOM until React commits, and cannot be entered or left.
	 *
	 * @remarks A segment is a row index only when the value above it is an array, since a numeric segment under an object is a key (`2026`, `years.2026`).
	 */
	const hasRows = (path: string): boolean => {
		const snapshot = container.getSnapshot();
		const segments = path.split('.');
		return segments.every((segment, depth) => {
			const parent = depth === 0 ? undefined : selectValue(snapshot, segments.slice(0, depth).join('.'));
			return !Array.isArray(parent) || Number(segment) < parent.length;
		});
	};

	/**
	 * Enters the field at `path`: the container hears the focus, then the field's application.
	 *
	 * @remarks
	 * A field whose row is gone is not entered: its input can still hold focus until React commits the removal, and the container refuses a path with no row.
	 * A `recovered` visit is one the container already has, as when the form's effects run twice and the first run entered the field, so the application is not told of it again.
	 */
	const enter = (path: string, listener: FieldVisitListener, source: FormFieldSource, recovered = false): void => {
		if (!hasRows(path)) return;
		dropped = undefined;
		const entered = newVisit(path, listener, true);
		visit = entered;
		if (recovered && container.getFocusedPath() === path) {
			entered.confirmed = true;
			return;
		}
		container.focus(path, { source });
		entered.confirmed = container.getFocusedPath() !== undefined;
		listener.onFocus();
	};

	/**
	 * Drops the visit the container no longer has, without a blur: the field was left by a reset or a row operation, not by the user, and its path may name another field now.
	 *
	 * @remarks The container is the one owner of the visit, so a visit it was seen to open and has none of any more is over. A visit it has not opened yet is waiting for the delivery that queued it. The field of a dropped visit is remembered until the next field is entered, so its own blur, which can still arrive while its input is in the DOM, is not a visit.
	 */
	const followContainer = (): void => {
		if (!visit?.entered) return;
		if (container.getFocusedPath() !== undefined) visit.confirmed = true;
		else if (visit.confirmed) {
			dropped = visit.listener;
			visit = undefined;
		}
	};

	/**
	 * Enters the field that holds focus now, if one does.
	 *
	 * @remarks
	 * A focus React handled while it committed has been claimed by its field already, through the `focusProps` root that contains the element, which is the field whatever controls it registered, and by whoever moved it, as a component's mount effect that calls `setFocus`. A focus that happened before React did anything, as the browser's own `autofocus` of server-rendered HTML does, made no event to hear, so the field is the one whose registered control holds it. The focused element is looked up through every open shadow root, since the document reports the host.
	 */
	const enterFocusedField = (document: Document): void => {
		let active = document.activeElement;
		while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
		if (visit || !active || active === document.body) return;
		if (claimed?.target === active) return enter(claimed.path, claimed.listener, claimed.source, true);
		const holders = Array.from(controls.entries()).flatMap(([path, registrations]) =>
			registrations
				.filter(({ element }) => element.contains(active))
				.map(({ element, listener }) => ({ path, element, listener })),
		);
		const holder = holders.find(({ element }) => element === active) ?? holders[0];
		if (!holder) return;
		holding = active;
		enter(holder.path, holder.listener, 'user', true);
	};

	/**
	 * Decides where focus went, once every field it bubbled through has had its say.
	 *
	 * @remarks
	 * The event is settled once, whichever of the shadow roots it passes and the document hears it first: a move inside one shadow root never reaches the document, since both ends of it are the host there. The event is stale when its target is no longer the focused element of its tree, because a handler moved focus before the event reached the listener: the move has settled, or will, with its own event.
	 * Focus nobody claimed in the element the visit is already in is no move either: a commit that moves the element takes focus off it, and React gives it back while its own handlers are off.
	 * That holds again after the field left is told, since its `onBlur` is application code that can move focus too: the field focus was moving to is then not entered, and the move that was made is the settled one. The field that was claimed was never entered, so its own blur during that move is not a visit either.
	 */
	const settleFocus = (event: Event): void => {
		if (event === settled) return;
		settled = event;
		if (!isActive(event.target)) return;
		if (visit && claimed?.event !== event && event.composedPath()[0] === holding) return;
		const claim = claimed?.event === event ? claimed : undefined;
		claimed = undefined;
		if (held || !claim || !isVisitOf(claim.path)) press = undefined;
		held = undefined;
		followContainer();
		settling = claim;
		try {
			if (visit && !(claim && isVisitOf(claim.path))) leave(visit);
		} finally {
			settling = undefined;
		}
		if (claim && !visit?.entered && isActive(event.target)) enter(claim.path, claim.listener, claim.source);
	};

	/**
	 * Listens to the shadow root `node` is in, and to each one around it, while the registry listens to a document.
	 *
	 * @remarks A root a control registered in is heard before any focus inside it, since a listener added during the dispatch of an event on that root is not run for it: the first move inside the root, from an element that is no field's, would otherwise reach neither it nor the document. React handles the event first, on its root or portal container, which is that root or inside it.
	 */
	const listenIn = (node: Node): void => {
		if (!listening) return;
		for (let root = node.getRootNode(); isShadowRoot(root); root = root.host.getRootNode()) {
			if (shadowRoots.has(root)) continue;
			shadowRoots.add(root);
			root.addEventListener('focusin', settleFocus);
		}
	};

	/** Stops every listener of the document the registry was mounted on, and forgets its shadow roots and the press in progress. */
	const stopListening = (): void => {
		listening?.removeEventListener('focusin', settleFocus);
		listening?.removeEventListener('pointerdown', pressStart, true);
		listening?.removeEventListener('click', pressClicked, true);
		listening?.removeEventListener('keydown', settlePress, true);
		listening?.defaultView?.removeEventListener('blur', settlePress);
		shadowRoots.forEach((root) => root.removeEventListener('focusin', settleFocus));
		shadowRoots.clear();
		clearTimeout(clickTimer);
		clickTimer = undefined;
		listening = undefined;
		press = undefined;
		held = undefined;
	};

	/**
	 * Whether the press in progress is on the field: a press inside `root`, or on a label whose control is inside it.
	 *
	 * @remarks `root.contains` does not cross a shadow boundary, so a label whose control is in another tree than the root is not the field's. The press is looked up in its composed path, which does cross it.
	 */
	const isPressOfField = (root: Element): boolean => {
		const control = press?.label?.control;
		return !!press && (press.path.includes(root) || (!!control && root.contains(control)));
	};

	/**
	 * Starts a press, after settling the one before it.
	 *
	 * @remarks The browser takes focus off the field for as long as a press on a part that cannot take focus lasts, such as a label, and a label's activation gives it back to its control. The label is the first one of the event's composed path, which is the one inside the shadow root the press happened in.
	 */
	const pressStart = (event: Event): void => {
		settlePress();
		press = { path: event.composedPath(), label: event.composedPath().find(isLabel) };
	};

	/**
	 * Settles the press one task after its click, since a handler of the click may still move focus before the label's activation does.
	 *
	 * @remarks The click is heard in the capture phase, before the label's activation, so the task that follows it is after the control has been given focus back.
	 */
	const pressClicked = (): void => {
		clearTimeout(clickTimer);
		clickTimer = setTimeout(settlePress);
	};

	/**
	 * Settles the press, and leaves the field if the leave it held back is still waiting.
	 *
	 * @remarks
	 * A press settles one task after its click, or earlier at the next `pointerdown`, `keydown`, `focusin` or window blur, as the press of Radiant UI's `FocusWithinController` does. No timer settles it: a press that gets no click, as a touch that turns into a scroll, keeps the visit open until one of those, and `pointerup` does not end it, since on a touch screen it comes before the mouse events of the tap. Focus coming back to the field from outside it or from nothing is a `focusin` that ends the press and drops the leave through `settleFocus`, but a move between two controls of the field keeps the press, so a control that gives its focus up before the click is still held until the click, as in Radiant UI.
	 */
	const settlePress = (): void => {
		clearTimeout(clickTimer);
		clickTimer = undefined;
		press = undefined;
		const waiting = held;
		held = undefined;
		followContainer();
		if (waiting && visit === waiting) leave(waiting);
	};

	/**
	 * Tells the container that the field of the visit is gone, when the field is no longer mounted.
	 *
	 * @remarks
	 * It runs after the commit that removed the field, so a field that mounts again in that commit (its path
	 * changed with its row, or StrictMode unmounted and mounted it) is still where the user is. It speaks only for the visit the
	 * container still has: a reset or a row operation that dropped the visit ended it, and the container refuses a path with no
	 * row. It leaves at the path the container's visit has, which the container moved with the row, when that is the field's row by `identity`: the field cannot report where its row went, since it is gone. What its last native control said of the value stays with the visit and is reported around that blur, since the control's removal withdrew it before this runs and the commit it publishes is checked as it is published. The field's application is not told, since the field is gone with its handlers.
	 */
	const leaveRemoved = (listener: FieldVisitListener): void => {
		followContainer();
		const focused = container.getFocusedPath();
		if (visit?.listener !== listener || mounted.has(listener) || focused === undefined) return;
		if (identityOf(focused) !== visit.identity) return;
		const { left } = visit;
		visit = undefined;
		dropped = listener;
		if (left) container.reportNative({ [focused]: left });
		container.blur(focused);
		if (left) container.reportNative({ [focused]: null });
	};

	/**
	 * The path of the field `listener` identifies: the one it reports, or the one its row has now when it is the field the visit is in.
	 *
	 * @remarks A row operation gives the field's row a new path before React renders the field with it, so a field that reports a path whose row is not the visit's still names its old row, which may be another row's now; the visit then follows its row to the path the container has it at.
	 */
	const follow = (path: string, listener: FieldVisitListener): string => {
		if (visit?.listener !== listener) return path;
		if (identityOf(path) === visit.identity) visit.path = path;
		else followRow(visit);
		return visit.path;
	};

	/** Writes the container's value into the uncontrolled controls of `path` that show another one; returns whether it wrote. */
	const showValue = (path: string, registrations: readonly Registration[]): boolean => {
		const natives = nativeControls(registrations.filter(({ binding }) => binding.mode === 'uncontrolled'));
		const value = selectValue(container.getSnapshot(), path);
		const stale = natives.filter((control) => !controlMatches(control, value));
		for (const control of stale) writeControl(control, value);
		return stale.length > 0;
	};

	const writeBack = (): void => {
		const { rowIds } = container.getSnapshot();
		const reshaped = reshapedArrays(lastRowIds, rowIds);
		lastRowIds = rowIds;
		for (const [path, registrations] of Array.from(controls)) {
			if (reshaped.some((array) => path.startsWith(`${array}.`))) continue;
			if (showValue(path, registrations)) reportNative(path);
		}
	};

	/** Follows the container from now on, which holds what the controls show. */
	const listen = (): void => {
		lastRowIds = container.getSnapshot().rowIds;
		unsubscribe = container.subscribe(writeBack);
	};

	/**
	 * Brings a control that was just registered and the value the form holds together.
	 *
	 * @remarks
	 * A control that still shows what the server rendered takes the value, and so does one that registered before; a new one that shows something else was edited
	 * before hydration, and the form takes that. A single select with no option for its rendered value shows its first
	 * one instead, which is no edit; any other option is.
	 */
	const settle = (
		path: string,
		control: NativeControl,
		{ rendered, options }: Extract<FieldBinding, { mode: 'uncontrolled' }>,
	): void => {
		const value = selectValue(container.getSnapshot(), path);
		const registered = known.has(control);
		known.add(control);
		if (controlMatches(control, value)) return;
		const fallback = lacksOption(control, rendered) && (control as HTMLSelectElement).selectedIndex <= 0;
		if (registered || controlMatches(control, rendered) || fallback) {
			writeControl(control, value);
			return;
		}
		const read = readControl(control, value, options);
		if (!sameValue(read, value)) container.setValue(path, read);
	};

	/**
	 * Writes the value into a select again whenever its options change.
	 *
	 * @remarks
	 * A select keeps the option that is selected, not the value it was given, so a list that is replaced selects the first
	 * option, or the value comes back to an option that was added after it was dropped. The form holds the value either way:
	 * the control shows it, or shows nothing where the list has no option for it, never another option.
	 */
	const followOptions = (path: string, select: HTMLSelectElement): MutationObserver => {
		const observer = new MutationObserver(() => {
			writeControl(select, selectValue(container.getSnapshot(), path));
			reportNative(path);
		});
		observer.observe(select, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['value'],
			characterData: true,
		});
		return observer;
	};

	return {
		connect(next) {
			if (next === container) return;
			unsubscribe?.();
			container = next;
			if (unsubscribe) listen();
			for (const [path, registrations] of Array.from(controls)) showValue(path, registrations);
		},
		openVisit: () => visit,
		mount(document) {
			stopListening();
			listening = document;
			document.addEventListener('focusin', settleFocus);
			document.addEventListener('pointerdown', pressStart, true);
			document.addEventListener('click', pressClicked, true);
			document.addEventListener('keydown', settlePress, true);
			document.defaultView?.addEventListener('blur', settlePress);
			controls.forEach((registrations) => registrations.forEach(({ element }) => listenIn(element)));
			enterFocusedField(document);
			return () => {
				if (listening !== document) return;
				stopListening();
				visit = undefined;
				dropped = undefined;
			};
		},
		mountField(listener) {
			mounted.add(listener);
			return () => {
				mounted.delete(listener);
				followContainer();
				if (visit?.listener === listener) queueMicrotask(() => leaveRemoved(listener));
			};
		},
		register(path, element, binding, listener) {
			const registration: Registration = { element, binding, listener, identity: identityOf(path) };
			controls.set(path, [...(controls.get(path) ?? []), registration]);
			if (!unsubscribe) listen();
			listenIn(element);
			if (visit?.listener === listener) visit.left = undefined;
			let options: MutationObserver | undefined;
			if (binding.mode === 'uncontrolled' && isNativeControl(element)) {
				settle(path, element, binding);
				if (element instanceof HTMLSelectElement) options = followOptions(path, element);
			}
			reportNative(path);
			return () => {
				options?.disconnect();
				followContainer();
				const remaining = (controls.get(path) ?? []).filter((control) => control !== registration);
				if (remaining.length > 0) controls.set(path, remaining);
				else controls.delete(path);
				if (controls.size === 0) {
					unsubscribe?.();
					unsubscribe = undefined;
				}
				if (!isNativeControl(element)) return;
				if (nativeControls(remaining).length > 0) return reportNative(path);
				if (visit?.listener === listener) visit.left = readFactSafely(element, path) ?? undefined;
				container.reportNative({ [path]: null });
			};
		},
		change(path, element, options) {
			if (!isNativeControl(element)) return;
			container.setValue(path, readControl(element, selectValue(container.getSnapshot(), path), options));
			reportNative(path);
		},
		claim(path, event, listener) {
			const target = event.composedPath()[0] ?? null;
			holding = target;
			claimed = { path: follow(path, listener), event, listener, target, source: moving ? 'program' : 'user' };
			if (isNode(target)) listenIn(target);
		},
		release(reported, event, listener, root) {
			followContainer();
			const path = follow(reported, listener);
			if (settling?.listener === listener) return;
			if (visit ? !isVisitOf(path) : dropped === listener) return;
			const { relatedTarget: next, target } = event;
			if (next === null && isActive(target)) return;
			const document = isNode(next) ? next.ownerDocument : null;
			const stays = document !== null && isNode(next) && next.isConnected && next !== document.body;
			if (!stays && visit && isPressOfField(root)) {
				held = visit;
				return;
			}
			if (!stays) return leave(visit ?? newVisit(path, listener, false));
			if (visit) return;
			visit = newVisit(path, listener, false);
		},
		reportNative,
		inspect(path) {
			const registrations = controls.get(path) ?? [];
			return { registered: registrations.length > 0, native: nativeControls(registrations).length > 0 };
		},
		focus(path) {
			moveFocus(current(path));
		},
		focusFirst(paths) {
			moveFocus(firstInDocument(paths.flatMap(within)));
		},
		focusWithin(path) {
			moveFocus(firstInDocument(within(path)));
		},
	};
}
