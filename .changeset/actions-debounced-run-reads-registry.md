---
'@schema-engine/actions': patch
---

A debounced run now looks its handler up when it starts, as the dispatcher documents. Before, it kept the registration it had when it was dispatched: a registration replaced or removed during the wait still ran, and an entry whose type an earlier action of the same sequence registered ran at once, without its `debounce`. A registration removed during the wait is now reported to `onResults` as `No handler registered for action type: <type>`.
