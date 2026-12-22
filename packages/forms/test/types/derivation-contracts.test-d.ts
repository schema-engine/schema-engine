import { expectTypeOf } from 'vitest';
import {
	createFormEngine,
	createFormRuntime,
	type BuilderActionBaseContext,
	type DerivationIssue,
	type FormEngine,
	type FormEngineRuntime,
	type FormRuntime,
} from '@schema-engine/forms';
import type { FormStateIssue, FormStateSource } from '@/state-container/types';

/** What a mock of the runtime lacks when it was written without derivations: `getDerived` is required. */
type RuntimeWithoutGetDerived = Omit<FormRuntime, 'getDerived'>;

declare const runtimeWithout: RuntimeWithoutGetDerived;
// @ts-expect-error `getDerived` is required on a runtime
const mock: FormRuntime = runtimeWithout;
void mock;

/** What an adapter of the engine, written before derivations existed, looked like. */
type EngineBeforeDerivations = Omit<FormEngine, 'extend' | 'derivations' | 'getDerivationOrigins' | 'getSummary'> & {
	getSummary(): Omit<ReturnType<FormEngine['getSummary']>, 'derivations'>;
};

declare const oldEngine: EngineBeforeDerivations;
const adapter: FormEngineRuntime = oldEngine;
void adapter;

/** A consumer of the sources of an issue that handles each one and nothing else. */
function describeSource(source: FormStateSource): string {
	switch (source) {
		case 'server':
			return 'server';
		case 'validation':
			return 'validation';
		case 'native':
			return 'native';
		default:
			return source satisfies never;
	}
}
void describeSource;

declare const issue: DerivationIssue;
expectTypeOf(issue.source).toEqualTypeOf<'derivation'>();
expectTypeOf<FormStateIssue['source']>().toEqualTypeOf<FormStateSource>();

declare const created: ReturnType<typeof createFormRuntime>;
expectTypeOf(created.getDerived).toBeFunction();
expectTypeOf(created.getDerived).parameters.toEqualTypeOf<[id: string]>();

declare const engine: ReturnType<typeof createFormEngine>;
expectTypeOf(engine.derivations).toHaveProperty('get');
expectTypeOf(engine.getDerivationOrigins()).toEqualTypeOf<readonly string[]>();
expectTypeOf(engine.getSummary().derivations.count).toBeNumber();

/** A runtime and an action context written by hand before a failed derivation could be retried. */
declare const runtimeBeforeRetry: Omit<FormRuntime, 'retryDerived'>;
const stillARuntime: FormRuntime = runtimeBeforeRetry;
void stillARuntime;

declare const formBeforeRetry: Omit<BuilderActionBaseContext['form'], 'retryDerived'>;
const stillAForm: BuilderActionBaseContext['form'] = formBeforeRetry;
void stillAForm;
