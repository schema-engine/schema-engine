import { unannotatedEntryCalls } from './dist-pure.ts';

/**
 * Fails when a built entry file runs a call at load without marking it `@__PURE__`.
 *
 * @remarks
 * Runs after `build:lib`, against `dist`, which is what a bundler reads. A build that minifies drops the mark, so a
 * package that needs one is built without minifying.
 */
const calls = unannotatedEntryCalls();
if (calls.length > 0) {
	process.stderr.write(
		`[check-dist-pure] a built entry runs a call at load that a bundler cannot drop; mark it with /* @__PURE__ */ at its source, or name it in ALLOWED_CALLS with the reason:\n${calls.join('\n')}\n`,
	);
	process.exit(1);
}
process.stdout.write('[check-dist-pure] every top-level call of a built entry file is marked pure\n');
