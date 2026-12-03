/* WSPB — single source of truth for the app version.
   Kept in its own tiny file (not inline in app.js) so a future
   startUpdateCheck() can re-load just this instead of the whole app.js.
   `var`, not `const` -- this file may get re-injected via a fresh
   <script> tag on a version check, and re-declaring a const throws. */
var LATEST_APP_VERSION = "0.05.00";
