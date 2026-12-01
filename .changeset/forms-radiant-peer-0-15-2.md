---
'@schema-engine/forms-radiant': patch
---

Require `@ecopages/jsx`, `@ecopages/radiant` and `@ecopages/signals` 0.15.2 or later. A reactive list hydrates correctly when its first client value is shorter than the server rows, as the step indicators are after a client-side navigation to a form that kept a store. On 0.15.1 the extra server step stayed in the page.

```json
{
	"peerDependencies": {
		"@ecopages/jsx": ">=0.15.2",
		"@ecopages/radiant": ">=0.15.2",
		"@ecopages/signals": ">=0.15.2"
	}
}
```
