import { describe, expect, test } from 'vitest';
import { unannotatedCalls } from './dist-pure.ts';

const calls = (text: string): string[] => unannotatedCalls('entry.js', text);

describe('unannotatedCalls', () => {
	test('lists a top-level call that is not marked pure, so the check can fail', () => {
		const text = 'import { createRegistry } from "r";\nexport var contracts = createRegistry("Element", []);\n';
		expect(calls(text)).toEqual(['createRegistry("Element", []);']);
	});

	test('lists a call nested in a top-level expression and a new expression', () => {
		expect(calls('var a = [f()];\nvar b = new Set();\n')).toEqual(['f()];', 'new Set();']);
	});

	test('lists a tagged template like a call', () => {
		expect(calls('var a = css`color: red`;\n')).toEqual(['css`color: red`;']);
	});

	test('accepts a call marked pure', () => {
		expect(
			calls(
				'var a = /* @__PURE__ */ f();\nvar b = /* #__PURE__ */ new Set();\nvar c = /* @__PURE__ */ tag`x`;\n',
			),
		).toEqual([]);
	});

	test('refuses a mark that is not the whole word', () => {
		expect(calls('var a = /* @__PURE__NOT */ f();\n')).toEqual(['f();']);
		expect(calls('var a = /* @__PURE */ f();\n')).toEqual(['f();']);
	});

	test('ignores a call that runs later, inside a function', () => {
		expect(calls('function make() { return f(); }\nvar a = () => g();\n')).toEqual([]);
	});

	describe('a class runs these at definition', () => {
		test('its heritage', () => {
			expect(calls('class A extends mixin() {}\n')).toEqual(['mixin() {}']);
		});

		test('a decorator', () => {
			expect(calls('@register()\nclass A {}\n')).toEqual(['register()']);
			expect(calls('class A { @watch() m() {} }\n')).toEqual(['watch() m() {} }']);
		});

		test('a computed member key', () => {
			expect(calls('class A { [key()]() {} }\n')).toEqual(['key()]() {} }']);
			expect(calls('class A { [key()] = 1; }\n')).toEqual(['key()] = 1; }']);
		});

		test('a static property initializer', () => {
			expect(calls('class A { static x = f(); }\n')).toEqual(['f(); }']);
		});

		test('a static block', () => {
			expect(calls('class A { static { f(); } }\n')).toEqual(['f(); } }']);
		});
	});

	describe('a class runs these later', () => {
		test('a method, an accessor and the constructor', () => {
			expect(calls('class A { constructor() { f(); } m() { g(); } get x() { return h(); } }\n')).toEqual([]);
		});

		test('an instance property initializer', () => {
			expect(calls('class A { x = f(); }\n')).toEqual([]);
		});
	});
});
