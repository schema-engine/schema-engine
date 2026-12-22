export type DebounceOutcome<T> = { status: 'completed'; value: T } | { status: 'skipped' };

export interface DebounceScope {
	/**
	 * Runs `fn` after `delay` unless a later call with the same `key` replaces it.
	 *
	 * @remarks
	 * A replaced call whose `input` equals the replacing call's settles with that
	 * call's outcome, since the same work is still running. Any other replaced call
	 * resolves `skipped` at once.
	 *
	 * `signal` is the caller's. `fn` receives a signal that aborts only when the signal of every call
	 * waiting for its work has aborted, so a call that was overtaken never ends work another still wants;
	 * it is `undefined` when a waiting call gave none, as nothing then ends the work.
	 */
	debounce<T>(
		fn: (signal?: AbortSignal) => Promise<T> | T,
		delay: number,
		key: string,
		input: string,
		signal?: AbortSignal,
	): Promise<DebounceOutcome<T>>;
}

/**
 * @remarks
 * `settle` takes `unknown` results because one map holds calls of every result
 * type; a key is reused only by calls of the same type, so the replaced call
 * narrows the outcome back to its own.
 */
interface PendingDebounce {
	timeout: ReturnType<typeof setTimeout>;
	input: string;
	/** The signals of the calls waiting for the work: this one's and those it replaced with the same input. */
	signals: readonly (AbortSignal | undefined)[];
	settle: (outcome: DebounceOutcome<unknown> | Promise<DebounceOutcome<unknown>>) => void;
}

/**
 * A signal that aborts once every one of `signals` has, and the function that stops listening; `undefined` when
 * one of them is absent, since that caller never gives the work up.
 */
function whenAllAbort(signals: readonly (AbortSignal | undefined)[]): { signal?: AbortSignal; release(): void } {
	const all = signals.filter((signal): signal is AbortSignal => signal !== undefined);
	if (all.length < signals.length) return { release() {} };
	const controller = new AbortController();
	const check = (): void => {
		if (all.every((signal) => signal.aborted)) controller.abort(all[0].reason);
	};
	for (const signal of all) signal.addEventListener('abort', check);
	check();
	return {
		signal: controller.signal,
		release() {
			for (const signal of all) signal.removeEventListener('abort', check);
		},
	};
}

let callers = 0;

/**
 * `scope` for one caller whose results are its own: its calls still replace the pending ones of others under the same
 * key, but never share an outcome with them, so a call replaced by another caller's resolves `skipped`.
 */
export function debounceApart(scope: DebounceScope): DebounceScope {
	const caller = ++callers;
	return {
		debounce: (fn, delay, key, input, signal) => scope.debounce(fn, delay, key, `${caller}:${input}`, signal),
	};
}

/** Creates keyed debounce state private to its owner. */
export function createDebounceScope(): DebounceScope {
	const pending = new Map<string, PendingDebounce>();

	return {
		debounce<T>(
			fn: (signal?: AbortSignal) => Promise<T> | T,
			delay: number,
			key: string,
			input: string,
			signal?: AbortSignal,
		): Promise<DebounceOutcome<T>> {
			const existing = pending.get(key);
			const signals = existing?.input === input ? [...existing.signals, signal] : [signal];
			const outcome = new Promise<DebounceOutcome<T>>((resolve, reject) => {
				const timeout = setTimeout(async () => {
					pending.delete(key);
					const waiting = whenAllAbort(signals);
					try {
						resolve({ status: 'completed', value: await fn(waiting.signal) });
					} catch (error) {
						reject(error);
					} finally {
						waiting.release();
					}
				}, delay);

				pending.set(key, {
					timeout,
					input,
					signals,
					settle: (next) => resolve(next as DebounceOutcome<T> | Promise<DebounceOutcome<T>>),
				});
			});

			if (existing) {
				clearTimeout(existing.timeout);
				existing.settle(existing.input === input ? outcome : { status: 'skipped' });
			}

			return outcome;
		},
	};
}
