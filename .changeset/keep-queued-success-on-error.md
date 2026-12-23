---
"next-safe-action": patch
---

Fix `useOptimisticStateAction` dropping confirmed changes from the screen in two cases. When overlapping calls ended with one that returned no data (an error, a redirect, or an empty result), `optimisticState` rolled back past the earlier calls that had succeeded. After a `reset`, a discarded result could also reappear while a new queue of calls was still running.
