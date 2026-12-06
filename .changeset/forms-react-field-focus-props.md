---
'@schema-engine/forms-react': minor
---

`useFormField` returns `focusProps` (`{ onFocus, onBlur }`), which reports one focus and one blur per visit to a field, so blur validation, `touched` and the `field_focus` and `field_commit` actions follow the user leaving the field and not focus moving inside it. Spread it once per field, on the element that holds the field's controls (the control itself when there is only one), never nested inside another field's.

These are no longer a blur: a move between two controls of the field, a move into a popup the field renders in a portal (a select's list, a date picker), a press of the label of one of the field's controls, and a window or tab focus loss (tabbing away and back is one visit). A label bound to no control that takes focus, such as a group's, is still a leave when pressed. A field that unmounts while the user is in it is left, whether or not its widget forwards `fieldProps.ref`; a row that code removes or a reset ends the visit with no blur. The focus the form moves itself (`setFocus`, the first error after a failed submit, a row just added) reaches the actions as `source: 'program'`.

Before, the shadcn registry widgets wired `onBlur` to inner elements, so a required checkbox group under `validationMode: 'onBlur'` showed "required" as the user tabbed from its first box to its second, a select showed it as its list opened, and the drop zone was never touched. They now spread `focusProps` on the field's root, and `FieldGroup` takes a `focusProps` prop for it. Re-run `shadcn add` to update the copied widgets.

`fieldProps.onBlur` (uncontrolled) and the `onBlur` that `{ controlled: true }` returned are removed, since the handler's place is the field's root and not a control. To run your own code on a visit, pass `useFormField(config, { onFocus, onBlur })`: each is called once per visit.

Before:

```tsx
const { defaultValue, fieldProps } = useFormField(config);
return <input {...fieldProps} defaultValue={fieldText(defaultValue)} />;
```

```tsx
const { value, onChange, onBlur } = useFormField(config, { controlled: true });
return <Rating value={value} onChange={onChange} onBlur={onBlur} />;
```

After:

```tsx
const { defaultValue, fieldProps, focusProps } = useFormField(config);
return <input {...fieldProps} {...focusProps} defaultValue={fieldText(defaultValue)} />;
```

```tsx
const { value, onChange, focusProps } = useFormField(config, { controlled: true });
return (
	<div {...focusProps}>
		<Rating value={value} onChange={onChange} />
	</div>
);
```
