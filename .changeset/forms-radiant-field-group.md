---
'@schema-engine/forms-radiant': minor
---

`FieldGroup` is exported from `@schema-engine/forms-radiant/primitives`, with `FieldGroupConfig` and `FieldGroupProps`: the label, required marker, description and error around a control, as the built-in elements draw them. It takes the element's `config`.

```tsx
import { FieldGroup } from '@schema-engine/forms-radiant/primitives';

render: (config) => (
	<FieldGroup config={config}>
		<x-tone name={config.name} id={config.id} disabled={config.disabled} />
	</FieldGroup>
);
```

`labelPlacement` is `after` for a switch and `none` for a control that renders its own label. `labelFor={false}` is for a group with no single control, and `defaultValue` seeds a default that is not `config.defaultValue` as it is. The marker shows an authored `required` rule or a `require` constraint, and the field announces `aria-required` for the same.
