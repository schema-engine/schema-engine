---
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

`FormRenderer` and `FormProvider` (React) and `FormRenderer` (Radiant) take a `snapshot`, the values and row ids of a container that rendered the form elsewhere (`toHydration(container.getServerSnapshot())`), and start the form from it. A server can render a form again with what a visitor typed, rows they added included, and the client hydrates the same values and row ids; `defaultValues` stay what `reset` restores. In both, only the first form starts from the snapshot, the hydration of one server render: a new config or engine starts from the form it replaces and keeps what the user changed, as any config change does. In Radiant a form rendered only on the client starts from its `snapshot` too, and `se-form-instance` uses a `hydration` it is given for its first form whether or not the server rendered it.
