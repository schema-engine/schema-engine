/** @jsxImportSource @ecopages/jsx */
import { RadiantElement, customElement, prop, state } from '@ecopages/radiant';
import type { JsxCustomElementAttributes } from '@ecopages/jsx';
import { ActionLanesSession, type LaneRun, type LaneSnapshot, type LanesSnapshot } from './action-lanes-session';
import type { PlaygroundSleep } from './action-playground-session';

export type ActionLanesProps = {
	/** How long a run takes, in milliseconds. */
	slowMs?: number;
	/** The `debounce` of the debounced entry, in milliseconds. */
	debounceMs?: number;
};

const RUN_LABEL: Record<LaneRun['state'], string> = {
	waiting: 'waiting',
	running: 'running',
	done: 'done',
	aborted: 'aborted',
	replaced: 'replaced',
};

function FireIcon() {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="currentColor"
			aria-hidden="true"
		>
			<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" />
		</svg>
	);
}

function ResetIcon() {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width="15"
			height="15"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2.25"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="M3 12a9 9 0 1 0 3-6.7" />
			<polyline points="3 4 3 9 8 9" />
		</svg>
	);
}

function liveMessage({ events, lanes }: LanesSnapshot): string {
	const last = events.at(-1);
	if (!last) return '';
	const title = lanes.find((lane) => lane.id === last.lane)?.title ?? last.lane;
	return `${title} run ${last.n} ${RUN_LABEL[last.state]}`;
}

function Lane({ lane }: { lane: LaneSnapshot }) {
	return (
		<div class="action-lane" data-lane={lane.id}>
			<div class="action-lane__label">
				<span class="action-lane__name">{lane.title}</span>
				<code class="action-lane__item">{lane.item}</code>
				<span class="action-lane__description">{lane.description}</span>
			</div>
			<ol class="action-lane__runs">
				{lane.runs.map((run) => (
					<li
						class="action-run"
						data-run={String(run.n)}
						data-state={run.state}
						aria-label={`${lane.title} run ${run.n} ${RUN_LABEL[run.state]}`}
					>
						<span class="action-run__n">{run.n}</span>
						<span class="action-run__state">{RUN_LABEL[run.state]}</span>
					</li>
				))}
			</ol>
		</div>
	);
}

/**
 * Interactive view of the serial lane of two entries, driven by a real dispatcher.
 *
 * @remarks
 * One fire is one `dispatch` of the trigger. The runs are slow on purpose, so a second fire arrives while the first is
 * running, and the two lanes answer it differently. Clicks are handled on the host, as in `se-action-playground`, and
 * `@state revision` is read in the template so a session snapshot re-renders.
 */
@customElement('se-action-lanes')
export class ActionLanesElement extends RadiantElement {
	@prop({ type: Number, attribute: 'slow-ms' }) slowMs = -1;
	@prop({ type: Number, attribute: 'debounce-ms' }) debounceMs = -1;
	@state revision = 0;

	/** Replaces how a run waits, for a test that ends each run by hand. */
	sleep: PlaygroundSleep | undefined;

	private session: ActionLanesSession | null = null;
	private unsubscribe: (() => void) | null = null;

	protected override onConnected(): void {
		this.addEventListener('click', this.onHostClick);
		this.startSession();
		this.setAttribute('data-ready', '');
	}

	override disconnectedCallback(): void {
		this.removeEventListener('click', this.onHostClick);
		this.stopSession();
		super.disconnectedCallback();
	}

	private startSession(): void {
		this.stopSession();
		const session = new ActionLanesSession({
			...(this.slowMs >= 0 ? { slowMs: this.slowMs } : {}),
			...(this.debounceMs >= 0 ? { debounceMs: this.debounceMs } : {}),
			...(this.sleep ? { sleep: this.sleep } : {}),
		});
		this.session = session;
		this.unsubscribe = session.subscribe(() => {
			this.revision += 1;
		});
		this.revision += 1;
	}

	private stopSession(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
		this.session?.dispose();
		this.session = null;
	}

	private onHostClick = (event: Event) => {
		if (!(event.target instanceof Element)) return;
		const target = event.target.closest('[data-lanes-action]');
		if (!(target instanceof HTMLElement) || !this.contains(target)) return;
		if (target.dataset.lanesAction === 'reset') this.session?.reset();
		else this.session?.fire();
	};

	override render() {
		const snapshot = this.session?.snapshot() ?? new ActionLanesSession().snapshot();
		return (
			<article
				class="action-playground action-lanes"
				data-example="lanes"
				data-phase={snapshot.phase}
				data-revision={String(this.revision)}
			>
				<header class="action-playground__header">
					<button
						type="button"
						class="action-playground__control"
						data-phase="idle"
						data-lanes-action="fire"
						aria-label="Fire change"
					>
						<FireIcon />
					</button>
					<div class="action-playground__copy">
						<h3 class="action-playground__title">{snapshot.name}</h3>
						<p class="action-playground__description">{snapshot.description}</p>
					</div>
					<button
						type="button"
						class="action-playground__control action-lanes__reset"
						data-phase="done"
						data-lanes-action="reset"
						aria-label="Reset lanes"
						disabled={snapshot.fires === 0}
					>
						<ResetIcon />
					</button>
				</header>
				<div class="action-lanes__stage">
					{snapshot.lanes.map((lane) => (
						<Lane lane={lane} />
					))}
				</div>
				<ol class="action-lanes__events" aria-label="What the dispatcher did, in order">
					{snapshot.events.map((event) => (
						<li data-state={event.state}>
							<span>{event.lane}</span> run {event.n} {RUN_LABEL[event.state]}
						</li>
					))}
				</ol>
				<pre class="action-playground__code">
					<code>{snapshot.code}</code>
				</pre>
				<div class="sr-only" aria-live="polite">
					{liveMessage(snapshot)}
				</div>
			</article>
		);
	}
}

declare module '@ecopages/jsx' {
	interface JsxCustomIntrinsicElements {
		'se-action-lanes': JsxCustomElementAttributes<ActionLanesElement, ActionLanesProps>;
	}
}
