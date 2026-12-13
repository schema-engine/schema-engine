---
'@schema-engine/forms-react': patch
---

The label of the React Aria slider no longer points its `for` at the slider's root `div`, which no label labels. React Aria gives the thumb's input an id that no prop sets, so the label names the slider (through the slider's `aria-label`, as before) and focuses nothing, like the label of a radio group. The registry sources are copied into apps, so copy the React Aria `form-slider` element again.
