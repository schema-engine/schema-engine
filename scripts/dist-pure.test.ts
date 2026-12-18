import { transformSync } from 'esbuild';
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
		expect(calls('var a = /* @__PURE__ */ f();\nvar b = /* #__PURE__ */ new Set();\n')).toEqual([]);
	});

	test('lists a tagged template even when it is marked, since a bundler keeps it', () => {
		expect(calls('var a = /* @__PURE__ */ tag`x`;\n')).toEqual(['tag`x`;']);
	});

	test('refuses a mark that an identifier character follows, as a bundler does', () => {
		expect(calls('var a = /* @__PURE__é */ f();\n')).toEqual(['f();']);
		expect(calls('var a = /* @__PURE__中 */ f();\n')).toEqual(['f();']);
		expect(calls('var a = /* @__PURE__$ */ f();\n')).toEqual(['f();']);
		expect(calls('var a = /* @__PURE__1 */ f();\n')).toEqual(['f();']);
		expect(calls('var a = /* @__PURE__ -x */ f();\n')).toEqual([]);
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

		test('a computed key of an object method or accessor inside a static block', () => {
			expect(calls('class A { static { const o = { [key()]() {} }; } }\n')).toEqual(['key()]() {} }; } }']);
			expect(calls('class A { static { const o = { get [key()]() { return 1; } }; } }\n')).toEqual([
				'key()]() { return 1; } }; } }',
			]);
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

describe('a branch that never runs', () => {
	test('a literal false condition skips the branch it guards, and a literal true one skips the else', () => {
		expect(calls('class A { static { if (false) f(); } }\n')).toEqual([]);
		expect(calls('class A { static { if (true) f(); else g(); } }\n')).toEqual(['f(); else g(); } }']);
		expect(calls('var a = false ? f() : 1;\n')).toEqual([]);
		expect(calls('var a = true ? 1 : f();\n')).toEqual([]);
		expect(calls('var a = false && f();\n')).toEqual([]);
		expect(calls('var a = true || f();\n')).toEqual([]);
		expect(calls('var a = true && f();\n')).toEqual(['f();']);
	});

	test('a branch behind a condition that is not a literal is read', () => {
		expect(calls('class A { static { if (flag) f(); } }\n')).toEqual(['f(); } }']);
	});

	test('the output of esbuild for a static block with a dead branch, as a package would build it', () => {
		const { code } = transformSync('class A { static { if (false) f(); } }\nexport { A };\n', {
			loader: 'ts',
			format: 'esm',
			target: 'esnext',
		});
		expect(calls(code)).toEqual([]);
	});
});
