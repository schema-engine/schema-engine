---
'@schema-engine/forms': minor
---

The `required` rule counts text of only whitespace and invisible characters as empty, so `'   '` and a zero-width space (`'\u200B'`) no longer pass a required field. The invisible characters are Unicode's default-ignorable code points: zero-width spaces and joiners, the word joiner, the byte order mark, the soft hyphen, bidi controls, variation selectors and Hangul fillers. A character inside visible text is content, such as the joiner inside an emoji sequence. There is no option to turn this off; an application that needs the old check can register its own `required` rule, since the last registration of a `$type` wins.

`minLength` and `maxLength` take an optional `trim` that counts the text without the whitespace and invisible characters at either end, keeping a variation selector that ends a visible character (`❤️`). It is off by default, since spaces matter in a password. No rule changes the submitted value.

```ts
const bio = {
	$type: 'textarea',
	name: 'bio',
	rules: [{ $type: 'required' }, { $type: 'minLength', value: 10, trim: true }],
};
```
