---
'@schema-engine/forms-react': patch
---

Registry date and date range pickers use the `calendar` of the app's shadcn install, as their item already declared, and no longer install a calendar copy of their own that nothing imported (delete `components/ui/schema-engine/components/calendar.tsx` after re-adding). A drop zone field now shows why a file was refused (too large, too small, not accepted) and keeps the files of the selection that fit, and the React Aria drop zone applies `accept` and the size bounds to a drop and to the file chooser alike. An empty date range field shows empty From and To segments, not today, and takes a date typed one segment at a time.
