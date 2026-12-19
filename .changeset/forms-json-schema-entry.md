---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

The JSON Schema export and the authoring text move off `FormEngine` into functions of the new entry `@schema-engine/forms/json-schema`, so an app that only validates and renders a form no longer bundles Zod's JSON Schema converter (the `createFormEngine` bundle is 22 percent smaller, the React app 14 percent, the Radiant app 7 percent). Call `generateFormConfigSchema`, `generateActionConfigSchema`, `generateJSONSchemaCollection`, `getFormConfigStandardSchema`, `getActionConfigStandardSchema`, `getSchemaCatalog`, `describeRecipe`, `describeViewCatalog` and `getAuthoringInstructions` from there with the engine as the first argument, and wrap a `submissionSchema(config)` whose `~standard.jsonSchema` you read in `withJsonSchema(...)`: `SubmissionSchema` no longer extends `StandardJSONSchemaV1`, so passing it to a parameter typed as one stops compiling, and plain JavaScript gets a `TypeError` from the library that reads `jsonSchema`. The `FormConfigSchemaHoist` type leaves the root entry for `@schema-engine/forms/json-schema`. The engine reads a value schema's kind without the converter, which reads a list whose items are a registered or recursive record schema as `rows`, not as a list of values.
