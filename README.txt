RAALHU — ISLAND DAY / MIDNIGHT TIDE (v8)

Installation on top of the Mobile and Footer v7 update:
  Replace index.html and about.html in the website root.
  Add css/raalhu-theme.css and js/raalhu-theme.js in their existing folders.
  Do not replace any other existing CSS, JS, map data or assets.
  Both pages link the new versioned files; all four files must be uploaded together.

One final shared semantic colour layer overrides legacy theme declarations without changing
legacy layout rules. Island Day uses #F5F6F2 and #247D75 (button fill), with #1E7068
for smaller accent text. Midnight Tide uses #101B20 and #8DD5C5. The existing default
(dark) is preserved; a saved preference overrides it. The landing ocean's time-based
lighting and scientific map colour ramps are independent of theme preference.

Validation: Chromium checks at 320, 390, 768, 844, 1024 and 1440px widths in both modes;
all three insights tabs populated with sample data; dropdown opening and theme switching
without changing sample selection, time or layer. Reduced-motion support retained.
Local navigation was blocked, so CSS and JS were loaded inline in the test harness and
localStorage was simulated. Live model data, external fonts, production caching, actual
cross-page storage and physical devices remain to be verified on the deployed website.
