import { describe, expect, test } from 'vitest';
import { unannotatedCalls } from './dist-pure.ts';

describe('unannotatedCalls', () => {
	test('lists a top-level call that is not marked pure, so the check can fail', () => {
		const text = 'import { createRegistry } from "r";\nexport var contracts = createRegistry("Element", []);\n';
		expect(unannotatedCalls('entry.js', text)).toEqual(['createRegistry("Element", []);']);
	});

	test('lists a call nested in a top-level expression and a new expression', () => {
		expect(unannotatedCalls('entry.js', 'var a = [f()];\nvar b = new Set();\n')).toEqual(['f()];', 'new Set();']);
	});

	test('accepts a call marked pure', () => {
		const text = 'var a = /* @__PURE__ */ f();\nvar b = /* #__PURE__ */ new Set();\n';
		expect(unannotatedCalls('entry.js', text)).toEqual([]);
	});

	test('ignores a call that runs later, inside a function or a class', () => {
		const text = 'function make() { return f(); }\nvar a = () => g();\nclass C { m() { return h(); } }\n';
		expect(unannotatedCalls('entry.js', text)).toEqual([]);
	});
});
