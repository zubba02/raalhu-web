RAALHU / FORECAST WORKSPACE V9

Install over the Day & Night V8 website. Upload the following files to the same paths in the existing repository:
  index.html                 replace
  css/raalhu-workspace.css   add
  js/raalhu.js               replace (UI-only chart placement and delegated event updates)
  js/raalhu-alive.js         replace (chart animation selector only)

Keep about.html, all other existing CSS/JS, data folders, and assets. Commit together; the new cache-busting query strings are already in index.html.

The original forecast engine was taken from the supplied raalhu (1).js; only chart layout, renderPane presentation and delegated DOM events are changed. Scientific calculations, shaders, data fetches, colour ramps, map fit/zoom behaviour and forecast time calculations remain unchanged. Back up your current files first, especially if you have independently updated the forecast engine since the supplied version.

Tests: 36 populated browser layout cases (6 viewport sizes x 2 themes x 3 insights tabs), using sample model readings and the native chart/legend rendering. No horizontal overflow or JavaScript exceptions in these tests. Chart click changed forecast hour and time readout. The live data files and map tiles were not available in the test environment; live map rendering and physical device checks remain necessary. No GitHub deployment performed.
