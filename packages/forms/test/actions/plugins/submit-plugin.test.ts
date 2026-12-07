import { test, expect, describe, beforeEach, afterEach } from 'vitest';
import { formSubmitPlugin, FormSubmitActionSchema, type FormSubmitAction } from '@/actions/plugins/form-submit.plugin';
import { createMockBuilderContext, setupTestEnvironment, createMockFetch, createFailingMockFetch } from '../__tools';

const submitAction: FormSubmitAction = {
	id: 'test-submit',
	$type: 'submit',
	enabled: true,
	endpoint: '/api/submit',
	method: 'POST',
};

async function sentEntries(formData: Record<string, unknown>): Promise<Array<[string, FormDataEntryValue]>> {
	let body: FormData | undefined;
	const plugin = formSubmitPlugin({
		request: async (_url, options) => {
			body = options.body as FormData;
			return Response.json({});
		},
		transformData: (data) => {
			const { __metadata: _metadata, ...values } = data;
			return values;
		},
	});
	const result = await plugin.execute(createMockBuilderContext(submitAction, { formData }));
	expect(result.success).toBe(true);
	const entries: Array<[string, FormDataEntryValue]> = [];
	body!.forEach((value, name) => entries.push([name, value]));
	return entries;
}

async function submitWith(response: Response) {
	const received: unknown[] = [];
	const plugin = formSubmitPlugin({
		request: async () => response,
		onSuccess: (data) => received.push(data),
	});
	const result = await plugin.execute(createMockBuilderContext(submitAction, { formData: { name: 'Ada' } }));
	return { result, received };
}

describe('SubmitPlugin', () => {
	let originalFetch: typeof fetch;

	beforeEach(() => {
		setupTestEnvironment();
		originalFetch = global.fetch;
		global.fetch = createMockFetch({
			'/api/submit': { ok: true, data: { success: true, id: '123' } },
		});
	});

	afterEach(() => {
		global.fetch = originalFetch;
	});

	describe('Schema Validation', () => {
		test('should validate valid submit action', () => {
			const validAction = {
				endpoint: '/api/submit',
				method: 'POST',
			};

			const result = FormSubmitActionSchema.parse(validAction);
			expect(result).toEqual(validAction);
		});

		test('should validate submit action with all optional fields', () => {
			const fullAction = {
				description: 'Submit the form data',
				endpoint: 'https://api.example.com/submit',
				method: 'PUT',
				successMessage: 'Form submitted successfully!',
				errorMessage: 'Failed to submit form',
				redirectUrl: '/success',
			};

			const result = FormSubmitActionSchema.parse(fullAction);
			expect(result).toEqual(fullAction);
		});

		test('should reject invalid endpoint', () => {
			const invalidAction = {
				endpoint: '', // Empty endpoint
				method: 'POST',
			};

			expect(() => FormSubmitActionSchema.parse(invalidAction)).toThrow('Endpoint cannot be empty');
		});

		test('should reject invalid method', () => {
			const invalidAction = {
				endpoint: '/api/submit',
				method: 'DELETE', // Invalid method
			};

			expect(() => FormSubmitActionSchema.parse(invalidAction)).toThrow();
		});

		test('should default method to POST', () => {
			const action = {
				endpoint: '/api/submit',
				// No method specified
			};

			const result = FormSubmitActionSchema.parse(action);
			expect(result.method).toBe('POST');
		});
	});

	describe('Plugin Factory', () => {
		test('should create plugin with default configuration', () => {
			const plugin = formSubmitPlugin();

			expect(plugin.$type).toBe('submit');
			expect(typeof plugin.execute).toBe('function');
			expect(plugin.schema).toBe(FormSubmitActionSchema);
			expect(plugin.metadata.defaultTriggers).toEqual(['form_submit']);
		});
	});

	describe('Action Execution', () => {
		test('should execute successful submit action', async () => {
			const plugin = formSubmitPlugin();

			const action: FormSubmitAction = {
				id: 'test-submit',
				$type: 'submit',
				enabled: true,
				endpoint: '/api/submit',
				method: 'POST',
			};

			const context = createMockBuilderContext(action, {
				formData: { name: 'John', email: 'john@example.com' },
			});
			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(result.message).toContain('Form submitted successfully');
		});

		test('should handle submit failure', async () => {
			global.fetch = createFailingMockFetch();

			const plugin = formSubmitPlugin();

			const action: FormSubmitAction = {
				id: 'test-submit',
				$type: 'submit',
				enabled: true,
				endpoint: '/api/submit',
				method: 'POST',
			};

			const context = createMockBuilderContext(action, {
				formData: { name: 'John', email: 'john@example.com' },
			});
			const result = await plugin.execute(context);

			expect(result.success).toBe(false);
			expect(result.error).toBe('Server error');
		});

		test('should call custom success handler', async () => {
			let successData: any = null;
			let successContext: any = null;

			const plugin = formSubmitPlugin({
				onSuccess: (data, context) => {
					successData = data;
					successContext = context;
				},
			});

			const action: FormSubmitAction = {
				id: 'test-submit',
				$type: 'submit',
				enabled: true,
				endpoint: '/api/submit',
				method: 'POST',
			};

			const context = createMockBuilderContext(action, {
				formData: { name: 'John', email: 'john@example.com' },
			});
			await plugin.execute(context);

			expect(successData).toEqual({ success: true, id: '123' });
			expect(successContext).not.toBeNull();
		});

		test('should call custom error handler', async () => {
			global.fetch = createFailingMockFetch();

			let errorData: any = null;
			let errorContext: any = null;

			const plugin = formSubmitPlugin({
				onError: (error, context) => {
					errorData = error;
					errorContext = context;
				},
			});

			const action: FormSubmitAction = {
				id: 'test-submit',
				$type: 'submit',
				enabled: true,
				endpoint: '/api/submit',
				method: 'POST',
			};

			const context = createMockBuilderContext(action, {
				formData: { name: 'John', email: 'john@example.com' },
			});
			await plugin.execute(context);

			expect(errorData).toBeInstanceOf(Error);
			expect(errorContext).not.toBeNull();
		});

		test('should transform data before sending', async () => {
			let requestBody: FormData | null = null;

			(global.fetch as any) = async (url: string, options: any) => {
				requestBody = options.body;
				const mockFetch = createMockFetch({
					[url]: { ok: true, data: { success: true, id: '123' } },
				});
				return mockFetch(url, options);
			};

			const plugin = formSubmitPlugin({
				transformData: (data, context) => ({
					...data,
					timestamp: '2024-01-01T00:00:00Z',
					formId: context.formId,
				}),
			});

			const action: FormSubmitAction = {
				id: 'test-submit',
				$type: 'submit',
				enabled: true,
				endpoint: '/api/submit',
				method: 'POST',
			};

			const context = createMockBuilderContext(action, {
				formData: { name: 'John', email: 'john@example.com' },
			});
			await plugin.execute(context);

			expect(requestBody).toBeInstanceOf(FormData);
			expect(requestBody!.get('name')).toBe('John');
			expect(requestBody!.get('email')).toBe('john@example.com');
			expect(requestBody!.get('timestamp')).toBe('2024-01-01T00:00:00Z');
			expect(requestBody!.get('formId')).toBe('test-form');
			expect(requestBody!.get('__metadata.totalFormTime')).toBe('1000');
			expect(requestBody!.get('__metadata.userInteractions')).toBe('5');
		});

		test('should use custom request adapter', async () => {
			let customRequestCalled = false;
			let requestUrl: string | null = null;
			let requestOptions: any = null;

			const plugin = formSubmitPlugin({
				request: async (url, options) => {
					customRequestCalled = true;
					requestUrl = url;
					requestOptions = options;
					const mockFetch = createMockFetch({
						[url]: { ok: true, data: { success: true, id: '123' } },
					});
					return mockFetch(url, options);
				},
			});

			const action: FormSubmitAction = {
				id: 'test-submit',
				$type: 'submit',
				enabled: true,
				endpoint: '/api/custom',
				method: 'PUT',
			};

			const context = createMockBuilderContext(action, {
				formData: { name: 'John', email: 'john@example.com' },
			});
			await plugin.execute(context);

			expect(customRequestCalled).toBe(true);
			expect(requestUrl).not.toBeNull();
			expect(requestUrl!).toBe('/api/custom');
			expect(requestOptions?.method).toBe('PUT');
		});

		test('should handle full URL endpoints', async () => {
			let requestUrl: string | null = null;

			(global.fetch as any) = async (url: string, options: any) => {
				requestUrl = url;
				const mockFetch = createMockFetch({
					[url]: { ok: true, data: { success: true, id: '123' } },
				});
				return mockFetch(url, options);
			};

			const plugin = formSubmitPlugin();

			const action: FormSubmitAction = {
				id: 'test-submit',
				$type: 'submit',
				enabled: true,
				endpoint: 'https://api.example.com/submit',
				method: 'POST',
			};

			const context = createMockBuilderContext(action, {
				formData: { name: 'John', email: 'john@example.com' },
			});
			await plugin.execute(context);

			expect(requestUrl).not.toBeNull();
			expect(requestUrl!).toBe('https://api.example.com/submit');
		});

		test('should include custom success and error messages', async () => {
			const plugin = formSubmitPlugin();

			const action: FormSubmitAction = {
				id: 'test-submit',
				$type: 'submit',
				enabled: true,
				endpoint: '/api/submit',
				method: 'POST',
				successMessage: 'Custom success message',
				errorMessage: 'Custom error message',
			};

			const context = createMockBuilderContext(action, {
				formData: { name: 'John', email: 'john@example.com' },
			});
			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(result.message).toBe('Custom success message');
		});

		test('should handle network errors', async () => {
			(global.fetch as any) = async () => {
				throw new Error('Network error');
			};

			const plugin = formSubmitPlugin();

			const action: FormSubmitAction = {
				id: 'test-submit',
				$type: 'submit',
				enabled: true,
				endpoint: '/api/submit',
				method: 'POST',
			};

			const context = createMockBuilderContext(action, {
				formData: { name: 'John', email: 'john@example.com' },
			});
			const result = await plugin.execute(context);

			expect(result.success).toBe(false);
			expect(result.error).toContain('Network error');
		});

		test('should handle File objects in form data', async () => {
			let requestBody: FormData | null = null;

			(global.fetch as any) = async (url: string, options: any) => {
				requestBody = options.body;
				const mockFetch = createMockFetch({
					[url]: { ok: true, data: { success: true, id: '123' } },
				});
				return mockFetch(url, options);
			};

			const plugin = formSubmitPlugin();

			const mockFile = new File(['file content'], 'test.txt', { type: 'text/plain' });

			const action: FormSubmitAction = {
				id: 'test-submit',
				$type: 'submit',
				enabled: true,
				endpoint: '/api/submit',
				method: 'POST',
			};

			const context = createMockBuilderContext(action, {
				formData: {
					name: 'John',
					email: 'john@example.com',
					avatar: mockFile,
				},
			});
			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(requestBody).toBeInstanceOf(FormData);
			expect(requestBody!.get('name')).toBe('John');
			expect(requestBody!.get('email')).toBe('john@example.com');
			expect(requestBody!.get('avatar')).toBeInstanceOf(File);
			expect((requestBody!.get('avatar') as File).name).toBe('test.txt');
		});

		test('should handle Blob objects in form data', async () => {
			let requestBody: FormData | null = null;

			// @ts-expect-error: Testing in Bun environment
			global.fetch = async (url: string, options: any) => {
				requestBody = options.body;
				const mockFetch = createMockFetch({
					[url]: { ok: true, data: { success: true, id: '123' } },
				});
				return mockFetch(url, options);
			};

			const plugin = formSubmitPlugin();

			const mockBlob = new Blob(['blob content'], { type: 'application/octet-stream' });

			const action: FormSubmitAction = {
				id: 'test-submit',
				$type: 'submit',
				enabled: true,
				endpoint: '/api/submit',
				method: 'POST',
			};

			const context = createMockBuilderContext(action, {
				formData: {
					name: 'John',
					document: mockBlob,
				},
			});
			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
			expect(requestBody).toBeInstanceOf(FormData);
			expect(requestBody!.get('name')).toBe('John');
			expect(requestBody!.get('document')).toBeInstanceOf(Blob);
		});
	});

	describe('Wire format', () => {
		test('sends each file of a drop zone as a file entry', async () => {
			const a = new File(['a'], 'a.pdf');
			const b = new File(['b'], 'b.pdf');
			const entries = await sentEntries({ attachments: [a, b] });
			expect(entries.map(([name, value]) => [name, (value as File).name])).toEqual([
				['attachments', 'a.pdf'],
				['attachments', 'b.pdf'],
			]);
		});

		test('sends a field named metadata as the field, not the action metadata', async () => {
			expect(await sentEntries({ metadata: 'mine' })).toEqual([['metadata', 'mine']]);
		});

		test('sends a mix of files, groups, rows, lists and booleans in one body', async () => {
			const file = new File(['x'], 'cv.pdf');
			const entries = await sentEntries({
				name: 'Ada',
				cv: [file],
				address: { street: 'Main' },
				contacts: [{ email: 'a@x.co' }],
				interests: ['sports', 'music'],
				agreed: true,
				newsletter: false,
				nickname: null,
			});
			expect(entries.map(([name, value]) => [name, value instanceof File ? value.name : value])).toEqual([
				['name', 'Ada'],
				['cv', 'cv.pdf'],
				['address.street', 'Main'],
				['contacts.0.email', 'a@x.co'],
				['interests', 'sports'],
				['interests', 'music'],
				['agreed', 'on'],
			]);
		});
	});

	describe('Error response', () => {
		test('a Problem Details error fails with its detail', async () => {
			const problem = {
				type: 'https://example.com/taken',
				title: 'Conflict',
				status: 409,
				detail: 'Email is taken',
			};
			const { result } = await submitWith(
				new Response(JSON.stringify(problem), {
					status: 409,
					statusText: 'Conflict',
					headers: { 'content-type': 'application/problem+json' },
				}),
			);
			expect(result).toMatchObject({ success: false, error: 'Email is taken' });
		});

		test("the server's message outranks the action's errorMessage, which replaces only a failure without one", async () => {
			const action: FormSubmitAction = { ...submitAction, errorMessage: 'Could not send the form' };
			const answer = (body: unknown, status: number) =>
				formSubmitPlugin({
					request: async () =>
						new Response(JSON.stringify(body), {
							status,
							headers: { 'content-type': 'application/problem+json' },
						}),
				}).execute(createMockBuilderContext(action, { formData: {} }));
			const offline = formSubmitPlugin({
				request: async () => {
					throw new TypeError('Failed to fetch');
				},
			}).execute(createMockBuilderContext(action, { formData: {} }));

			expect(await answer({ status: 429, detail: 'Too many tries, wait a minute' }, 429)).toMatchObject({
				success: false,
				error: 'Too many tries, wait a minute',
			});
			expect(await answer({ title: 'Internal Server Error', status: 500 }, 500)).toMatchObject({
				success: false,
				error: 'Could not send the form',
			});
			expect(await offline).toMatchObject({ success: false, error: 'Could not send the form' });
		});

		test('a Problem Details error with only a title fails with the status', async () => {
			const { result } = await submitWith(
				new Response(JSON.stringify({ title: 'Conflict', status: 409 }), {
					status: 409,
					statusText: 'Conflict',
					headers: { 'content-type': 'application/problem+json' },
				}),
			);
			expect(result).toMatchObject({ success: false, error: 'HTTP 409: Conflict' });
		});
	});

	describe('Success response', () => {
		test('a 204 is a success with no data', async () => {
			const { result, received } = await submitWith(new Response(null, { status: 204 }));
			expect(result).toMatchObject({ success: true, data: undefined });
			expect(received).toEqual([undefined]);
		});

		test('a text/plain 200 is a success with its text as data', async () => {
			const { result, received } = await submitWith(
				new Response('Thanks', { status: 200, headers: { 'content-type': 'text/plain' } }),
			);
			expect(result).toMatchObject({ success: true, data: 'Thanks' });
			expect(received).toEqual(['Thanks']);
		});

		test('a JSON content type whose body does not parse is a success with its text as data', async () => {
			const { result } = await submitWith(
				new Response('not json', { status: 200, headers: { 'content-type': 'application/json' } }),
			);
			expect(result).toMatchObject({ success: true, data: 'not json' });
		});

		test('a +json 200 is a success with its parsed body as data', async () => {
			const { result } = await submitWith(
				new Response('{"id":"8"}', {
					status: 200,
					headers: { 'content-type': 'application/vnd.api+json; charset=utf-8' },
				}),
			);
			expect(result).toMatchObject({ success: true, data: { id: '8' } });
		});

		test('a JSON 200 is a success with its parsed body as data', async () => {
			const { result } = await submitWith(Response.json({ id: '7' }));
			expect(result).toMatchObject({ success: true, data: { id: '7' } });
		});
	});

	describe('Integration', () => {
		test('should register plugin and execute successfully', async () => {
			const plugin = formSubmitPlugin();

			const action: FormSubmitAction = {
				id: 'integration-test',
				$type: 'submit',
				enabled: true,
				endpoint: '/api/integration',
				method: 'POST',
			};

			const context = createMockBuilderContext(action, {
				formData: { name: 'John', email: 'john@example.com' },
			});
			const result = await plugin.execute(context);

			expect(result.success).toBe(true);
		});
	});
});
