/**
 * Registers the Radiant UI elements the site renders beside the kit's, and starts the docs' own browser behaviour:
 * the toaster the demos notify through and the engine binding of the form previews.
 *
 * @remarks
 * An SSR script, so the server renders the elements and the browser upgrades them. The kit's elements and client
 * script register the shell's own elements, the router, the copy buttons and search.
 */
/* oxlint-disable import/no-unassigned-import -- custom-element side effects */
import '@ecopages/radiant-ui/cycle-toggle';
import '@ecopages/radiant-ui/toast';
/* oxlint-enable import/no-unassigned-import */

import { installPreviewEngineBinding } from '@/lib/preview-engine-binding';
import { installDocsToastShell } from '@/lib/docs-toast-shell';

installDocsToastShell();
installPreviewEngineBinding();
