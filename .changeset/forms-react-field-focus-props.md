---
'@schema-engine/forms-react': minor
---

Report one focus and one blur per visit to a field, so blur validation runs when the user leaves a field and not while they are still in it.

`useFormField` returns `focusProps` (`{ onFocus, onBlur }`), to be spread once per field, on the element that holds the field's controls, and never nested inside another field's. A move of focus between two controls of the field, or into a popup the field renders in a portal (a select's list, a date picker), is neither a blur nor a second focus. Before, the shadcn registry widgets wired `onBlur` to inner elements, so a required checkbox group under `validationMode: 'onBlur'` showed "required" as the user tabbed from its first box to its second, a select showed it as its list opened, and the drop zone never reported a blur, so it was never touched. They now spread `focusProps` on the field's root, and `FieldGroup` takes a `focusProps` prop for it. Re-run `shadcn add` to update the copied widgets.

`fieldProps.onBlur` (uncontrolled) and the `onBlur` that `{ controlled: true }` returned are removed, since the handler's place is the field's root and not a control. `useFormField(config, { onFocus, onBlur })` calls your own handlers once per visit.

The form listens to the `focusin` of its document, once, while it is mounted, and stops when it unmounts; in a form rendered in a shadow root it also listens at that root, since a move between two elements of one shadow root is retargeted to the same host on both sides and never reaches the document, and it settles each event once. A field that moves with its row (a row removed or reordered by code while the user is in it) is the same field at its new path, and a visit the container ended (a reset or a removed row) is over for the form too, so the next field entered is the next visit and nothing is blurred for the field that is gone, even when its input still holds focus before React removes it, and a field whose row is gone is never entered. A field that holds focus when the form mounts (`autoFocus`) is entered then, through the `focusProps` root that contains the focused element, and only once when StrictMode runs the form's effects twice. If a field's `onBlur` moves focus on, the field focus was moving to is not entered. A field that unmounts in the middle of its visit tells the container it was left whether or not its widget forwarded `fieldProps.ref` to a control: the field's life, not its ref, decides.

The focus the form moves itself (`setFocus`, the first error after a failed submit, a row that was just added) is reported to the container as `source: 'program'`.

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
