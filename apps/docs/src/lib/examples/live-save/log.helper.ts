import * as z from 'zod/mini';
import { defineAction } from '@schema-engine/actions';
import type { BuilderActionBaseContext, FormActionTrigger, FormFetch } from '@schema-engine/forms';

/** One line of the log: what happened, and when, in milliseconds since the log began. */
export interface LogEntry {
	kind: 'event' | 'request' | 'response';
	at: number;
	text: string;
}

/** The lines a form's requests and triggers have written, oldest first. */
export interface Log {
	readonly entries: readonly LogEntry[];
	add(kind: LogEntry['kind'], text: string): void;
	/** Calls `listener` after each line is added, and returns the function that stops it. */
	subscribe(listener: () => void): () => void;
}

export function createLog(): Log {
	const began = performance.now();
	const entries: LogEntry[] = [];
	const listeners = new Set<() => void>();
	return {
		entries,
		add(kind, text) {
			entries.push({ kind, text, at: Math.round(performance.now() - began) });
			for (const listener of listeners) listener();
		},
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
	};
}

const isAbort = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError';

/**
 * A `fetch` that writes each request and how it ended to `log`, then hands them on to `base`.
 *
 * @remarks
 * Give the result to the engine as its `fetch` and every request a form makes, from an action or a rule, is in the log
 * as it happens: the line of a request is written when it starts, so the log shows the order they were sent in.
 */
export function logFetch(base: FormFetch, log: Log): FormFetch {
	return async (input, init) => {
		const method = (init?.method ?? 'GET').toUpperCase();
		const target = `${method} ${new URL(String(input), 'http://app.test').pathname}`;
		const body = typeof init?.body === 'string' ? ` ${init.body}` : '';
		const started = performance.now();
		log.add('request', `${target}${body}`);
		try {
			const response = await base(input, init);
			log.add(
				'response',
				`${target} answered ${response.status} after ${Math.round(performance.now() - started)} ms`,
			);
			return response;
		} catch (error) {
			if (isAbort(error)) log.add('response', `${target} was aborted`);
			throw error;
		}
	};
}

const defineFormAction = defineAction<BuilderActionBaseContext, FormActionTrigger>();

/** Writes the lines of `log` into `list`, an `<ol>` of the page, as they are added; the returned function stops it. */
export function showLog(list: HTMLElement, log: Log): () => void {
	const render = () => {
		list.replaceChildren(
			...log.entries.map((entry) => {
				const line = document.createElement('li');
				line.dataset.kind = entry.kind;
				line.dataset.at = String(entry.at);
				const time = document.createElement('time');
				time.textContent = `${(entry.at / 1000).toFixed(2)} s`;
				line.append(time, ' ', entry.text);
				return line;
			}),
		);
	};
	render();
	return log.subscribe(render);
}

/**
 * The `log_trigger` action: writes the trigger it answered, and the field or step it answered for, to `log`.
 *
 * @remarks
 * The entry names the triggers to write, so a form shows what its saves were answers to, such as the commit of a field
 * whose value was not valid and so was never sent.
 */
export const logTriggerAction = (log: Log) =>
	defineFormAction({
		$type: 'log_trigger',
		schema: z.object({}),
		metadata: { name: 'Log the trigger', defaultTriggers: ['form_change'] },
		execute: ({ trigger, field, stepId, changed }) => {
			if (field) log.add('event', `${trigger} ${field.path} (${field.valid ? 'valid' : 'not valid'})`);
			else if (changed) log.add('event', `${trigger} ${changed.join(', ')}`);
			else log.add('event', `${trigger} ${stepId}`);
			return { success: true };
		},
	});
