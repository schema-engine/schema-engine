import type { FormFetch } from '@/lib/form-fetch';

/** One request a probe received: the signal it carried, and the way to answer it. */
export interface ProbeCall {
	readonly input: string | URL;
	readonly signal: AbortSignal | undefined;
	answer(body: unknown): void;
}

/**
 * A request function that holds each request until the test answers it, and ignores the signal it was given, so a
 * test sees what reached it and whether the caller ended the request by itself.
 */
export function createFetchProbe(): { fetch: FormFetch; calls: ProbeCall[]; answerAll(body: unknown): void } {
	const calls: ProbeCall[] = [];
	let standing: { body: unknown } | undefined;
	const fetch: FormFetch = (input, init) =>
		new Promise((resolve) => {
			const call = {
				input,
				signal: init?.signal ?? undefined,
				answer: (body: unknown) => resolve(Response.json(body)),
			};
			calls.push(call);
			if (standing) call.answer(standing.body);
		});
	return {
		fetch,
		calls,
		/** Answers every request held now and every later one with `body`, so a test can let the rest of a check finish. */
		answerAll(body) {
			standing = { body };
			for (const call of calls) call.answer(body);
		},
	};
}
