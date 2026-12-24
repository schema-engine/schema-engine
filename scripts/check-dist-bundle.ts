import path from 'node:path';
import { type BundleReport, localeControl, measureBundle, vacuousBundle } from './bundle-weight.ts';
import {
	appFixtures,
	budgetLabelProblems,
	derivationFixtures,
	debuggerRecipe,
	moduleProblems,
	recipeProblems,
	entryFixtures,
	jsonSchemaControlProblems,
	jsonSchemaModuleProblems,
	quickStartFixture,
} from './dist-bundle.ts';

const kilobytes = (bytes: number): string => `${(bytes / 1024).toFixed(1)} KiB`;

/**
 * What an entry or an app bundle may weigh, in bytes: what it loads first, and where it loads more on demand, what it
 * loads once every lazy widget has been used.
 *
 * @remarks
 * Compressed sizes are each chunk compressed on its own, as a server sends them. Each limit is about one percent above
 * the size measured when it was set. Raise one for a change that is right and say why in the change; never cut a
 * feature to fit it, and never lower a limit to hide that a change grew the bundle.
 */
interface Budget {
	readonly minified: number;
	readonly gzip: number;
	readonly brotli: number;
	readonly totalMinified?: number;
	readonly totalGzip?: number;
	readonly totalBrotli?: number;
}

const BUDGETS: ReadonlyMap<string, Budget> = new Map([
	['@schema-engine/forms { createFormEngine } (no derivations)', { minified: 170_900, gzip: 56_200, brotli: 49_100 }],
	[
		'@schema-engine/forms { createFormRuntime } (no derivations)',
		{ minified: 102_000, gzip: 35_900, brotli: 32_500 },
	],
	['@schema-engine/forms/state-container (all)', { minified: 64_300, gzip: 23_000, brotli: 21_100 }],
	['@schema-engine/forms/browser (all)', { minified: 30_500, gzip: 10_150, brotli: 9_150 }],
	[
		'@schema-engine/forms/default-elements { InputElementContract }',
		{ minified: 45_800, gzip: 14_900, brotli: 13_300 },
	],
	[
		'react app: input, select, submit (engine and renderer, no widget code)',
		{ minified: 287_600, gzip: 97_000, brotli: 84_300 },
	],
	['react app: FormDebugger behind a production check', { minified: 287_800, gzip: 97_100, brotli: 84_300 }],
	[
		'react app: FormDebugger loaded with import()',
		{
			minified: 291_900,
			gzip: 100_200,
			brotli: 88_100,
			totalMinified: 298_400,
			totalGzip: 102_200,
			totalBrotli: 89_800,
		},
	],
	[
		'radiant app: input, select, submit',
		{
			minified: 550_400,
			gzip: 177_700,
			brotli: 151_000,
			totalMinified: 554_600,
			totalGzip: 179_300,
			totalBrotli: 152_400,
		},
	],
	[
		'radiant app: lazySchemaFormRegistrations',
		{
			minified: 607_700,
			gzip: 194_900,
			brotli: 167_800,
			totalMinified: 706_000,
			totalGzip: 218_600,
			totalBrotli: 188_600,
		},
	],
	[
		'radiant app: schemaFormRegistrations',
		{
			minified: 693_400,
			gzip: 211_700,
			brotli: 174_700,
			totalMinified: 697_600,
			totalGzip: 213_200,
			totalBrotli: 176_100,
		},
	],
]);

/**
 * Fails when a bundle of a built package holds a zod locale, and prints what each entry weighs.
 *
 * @remarks
 * `sideEffects: false` lets a bundler drop an unused module, not an unused member of a namespace object such as
 * zod's `core`, which re-exports every locale. Only a bundle shows whether the built code is shakeable, so this
 * runs after `build:lib`, against `dist`, with esbuild, the bundler that keeps the namespace.
 *
 * A pass must mean something, so the check first measures a control that reads `z.core` and requires it to hold
 * locales, and then requires every bundle to be non-empty and, for the entries that read zod, to hold zod.
 */
const control = await measureBundle(localeControl(path.resolve(import.meta.dirname, '../packages/forms')));
if (control.localeBytes === 0) {
	process.stderr.write(
		`[check-dist-bundle] the control that reads z.core holds no zod locale, so a bundle with none proves nothing: the locale folder or the match changed\n`,
	);
	process.exit(1);
}

const derivations = derivationFixtures();
const fixtures = [...entryFixtures(), quickStartFixture(), ...appFixtures(), ...derivations.free, derivations.control];
const reports: BundleReport[] = await Promise.all(fixtures.map((fixture) => measureBundle(fixture)));

const width = Math.max(...reports.map((report) => report.label.length));
for (const report of reports) {
	process.stdout.write(
		`${report.label.padEnd(width)}  min ${kilobytes(report.minified).padStart(9)}  gzip ${kilobytes(report.gzip).padStart(8)}  brotli ${kilobytes(report.brotli).padStart(8)}\n`,
	);
}

const unmatched = budgetLabelProblems(
	BUDGETS.keys(),
	reports.map((report) => report.label),
);
if (unmatched.length > 0) {
	process.stderr.write(`[check-dist-bundle] a budget guards no bundle:\n${unmatched.join('\n')}\n`);
	process.exit(1);
}

const recipeFailures = await recipeProblems(debuggerRecipe());
if (recipeFailures.length > 0) {
	process.stderr.write(
		`[check-dist-bundle] the debugger recipe of the docs does not load on demand:\n${recipeFailures.join('\n')}\n`,
	);
	process.exit(1);
}

const moduleFailures = fixtures.flatMap((fixture, index) => {
	const report = reports[index];
	return report ? moduleProblems(fixture, report) : [];
});
if (moduleFailures.length > 0) {
	process.stderr.write(
		`[check-dist-bundle] a bundle does not hold what its fixture states:\n${moduleFailures.join('\n')}\n`,
	);
	process.exit(1);
}

const overBudget = reports.flatMap((report) => {
	const budget = BUDGETS.get(report.label);
	if (!budget) return [];
	const measures: [string, number, number | undefined][] = [
		['first load', report.minified, budget.minified],
		['first load gzip', report.gzip, budget.gzip],
		['first load brotli', report.brotli, budget.brotli],
		['all lazy widgets used', report.totalMinified, budget.totalMinified],
		['all lazy widgets used gzip', report.totalGzip, budget.totalGzip],
		['all lazy widgets used brotli', report.totalBrotli, budget.totalBrotli],
	];
	return measures.flatMap(([name, measured, limit]) => {
		if (limit === undefined) return [];
		process.stdout.write(
			`[check-dist-bundle] ${report.label}: ${name} ${kilobytes(measured)} of ${kilobytes(limit)}${measured > limit ? ' OVER' : ''}\n`,
		);
		return measured > limit ? [`${report.label}: ${name} ${measured} bytes, limit ${limit}`] : [];
	});
});
if (overBudget.length > 0) {
	process.stderr.write(`[check-dist-bundle] a bundle is over its budget:\n${overBudget.join('\n')}\n`);
	process.exit(1);
}

const byLabel = (label: string): BundleReport | undefined => reports.find((report) => report.label === label);
const eager = byLabel('radiant app: schemaFormRegistrations');
const lazy = byLabel('radiant app: lazySchemaFormRegistrations');
if (eager && lazy) {
	const methods = ['minified', 'gzip', 'brotli'] as const;
	const deltas = methods.map((method) => [method, lazy[method] - eager[method]] as const);
	const signed = (bytes: number): string => `${bytes > 0 ? '+' : '-'}${kilobytes(Math.abs(bytes))}`;
	process.stdout.write(
		`[check-dist-bundle] lazy against eager first load: ${deltas.map(([method, delta]) => `${method} ${signed(delta)}`).join(', ')}; every lazy widget used against everything the eager app loads: minified ${signed(lazy.totalMinified - eager.totalMinified)}, gzip ${signed(lazy.totalGzip - eager.totalGzip)}, brotli ${signed(lazy.totalBrotli - eager.totalBrotli)}\n`,
	);
	const larger = deltas.filter(([, delta]) => delta >= 0).map(([method]) => method);
	if (larger.length > 0) {
		process.stderr.write(
			`[check-dist-bundle] the lazy first load is not smaller than the eager one on ${larger.join(', ')}\n`,
		);
		process.exit(1);
	}
}

const vacuous = reports.flatMap((report, index) => {
	const problem = vacuousBundle(report, fixtures[index]?.reachesZod ?? false);
	return problem === undefined ? [] : [problem];
});
if (vacuous.length > 0) {
	process.stderr.write(`[check-dist-bundle] a bundle proves nothing:\n${vacuous.join('\n')}\n`);
	process.exit(1);
}

const offenders = reports.filter((report) => report.localeBytes > 0);
if (offenders.length > 0) {
	const lines = offenders.map((report) => `${report.label}: ${report.localeBytes} bytes of zod locales`);
	process.stderr.write(
		`[check-dist-bundle] a bundle holds zod locales the package never loads; read zod members by name, not through z.core:\n${lines.join('\n')}\n`,
	);
	process.exit(1);
}
process.stdout.write(
	`[check-dist-bundle] ${reports.length} bundles hold no zod locale, and the control that reads z.core holds ${control.localeBytes} bytes\n`,
);

const JSON_SCHEMA_ENTRY = '@schema-engine/forms/json-schema (all)';
const jsonSchemaProblems = [
	...reports
		.filter(
			(report) =>
				report.label !== JSON_SCHEMA_ENTRY && !report.label.endsWith(' { createFormEngine, defineDerivation }'),
		)
		.filter(
			(report) =>
				derivations.free.some((fixture) => fixture.label === report.label) ||
				/^(radiant|react) app: /.test(report.label) ||
				report.label.endsWith('/state-container (all)') ||
				report.label.endsWith('/browser (all)') ||
				report.label.startsWith('@schema-engine/forms { createFormEngine, createFormRuntime }'),
		)
		.flatMap((report) => jsonSchemaModuleProblems(report.label, report)),
	...(byLabel(JSON_SCHEMA_ENTRY)
		? jsonSchemaControlProblems(JSON_SCHEMA_ENTRY, byLabel(JSON_SCHEMA_ENTRY) as BundleReport)
		: [`${JSON_SCHEMA_ENTRY} has no bundle, so the check has no control`]),
];
if (jsonSchemaProblems.length > 0) {
	process.stderr.write(
		`[check-dist-bundle] the JSON Schema export must reach only an app that imports @schema-engine/forms/json-schema:\n${jsonSchemaProblems.join('\n')}\n`,
	);
	process.exit(1);
}
process.stdout.write(
	`[check-dist-bundle] an app that never imports @schema-engine/forms/json-schema holds no JSON Schema converter\n`,
);

const derivationFree = reports.filter(
	(report) =>
		derivations.free.some((fixture) => fixture.label === report.label) ||
		report.label.startsWith('radiant app: ') ||
		report.label.endsWith(' { createFormEngine, createFormRuntime }'),
);
const withCode = derivationFree.filter((report) => report.derivationCode);
const withDefine = reports.find((report) => report.label === derivations.control.label);
const blind = withDefine !== undefined && withDefine.derivationModules.length === 0;
if (withCode.length > 0 || !withDefine?.derivationCode || blind) {
	const problems = [
		...withCode.map(
			(report) =>
				`${report.label} holds derivation code (${report.derivationModules.join(', ') || 'by its text'}), though it never imports defineDerivation`,
		),
		...(withDefine?.derivationCode
			? []
			: [`${derivations.control.label} holds no derivation code, so the check cannot see it`]),
		...(blind
			? [
					`${derivations.control.label} has bytes from no module of it in the source maps, so the check could not attribute a module`,
				]
			: []),
	];
	process.stderr.write(
		`[check-dist-bundle] derivation code must reach only an app that imports defineDerivation:\n${problems.join('\n')}\n`,
	);
	process.exit(1);
}
process.stdout.write(`[check-dist-bundle] an app without defineDerivation holds no derivation code\n`);
