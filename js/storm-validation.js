/* Storm validation: buoy comparison shown under the storm map for events that have one.
   Figures live in data/storm-validation/<event>/ (outside data/storm/<event>/, which each new
   storm run replaces). The section stays hidden until at least one figure loads. */
(function () {
  "use strict";

  var EVENTS = {
    "2026-12-storm": {
      folder: "data/storm-validation/2026-12-storm/",
      main: { file: "timeseries_all.png", alt: "Significant wave height measured by the two Spotter buoys compared with the Raalhu Storm SWAN ensemble, 10 to 14 December 2026", caption: "Wave height at the two buoys. Black: buoy, every 30 minutes. Blue line: average of the five Raalhu Storm runs. Shaded: range across the five runs. Dashed line: Kaani crossing near L. Kadhdhoo." },
      more: [
        { file: "scatter.png", alt: "Scatter plot of model against buoy wave height", caption: "Model against buoy every 3 hours. Points on the dashed line are perfect; above it the model is too high, below it too low. Bars show the spread across the five runs." },
        { file: "timeseries_SPOT-30194R.png", alt: "Wave height, period and direction at the Spotter off Malé", caption: "Spotter off Malé: wave height, wave period and the direction waves came from." },
        { file: "timeseries_SPOT-30375R.png", alt: "Wave height, period and direction at the Spotter in south-west Ari", caption: "Spotter in south-west Ari: wave height, wave period and the direction waves came from." }
      ]
    }
  };

  function currentEvent() {
    try { return new URLSearchParams(location.hash.slice(1)).get("e"); } catch (e) { return null; }
  }

  function figure(cfg, f, big) {
    var fig = document.createElement("figure");
    fig.className = "sv-fig" + (big ? " sv-fig-main" : "");
    fig.hidden = true;
    var a = document.createElement("a");
    a.href = cfg.folder + f.file;
    a.target = "_blank";
    a.rel = "noopener";
    a.title = "Open full size";
    var img = new Image();
    img.decoding = "async";
    img.alt = f.alt;
    img.onload = function () { fig.hidden = false; document.getElementById("stormValidation").hidden = false; };
    img.onerror = function () { fig.remove(); };
    img.src = cfg.folder + f.file + "?v=1";
    a.appendChild(img);
    var cap = document.createElement("figcaption");
    cap.textContent = f.caption;
    fig.appendChild(a);
    fig.appendChild(cap);
    return fig;
  }

  var shownFor = null;
  function render() {
    var sec = document.getElementById("stormValidation");
    if (!sec) return;
    var id = currentEvent() || (document.getElementById("evSel") || {}).value;
    var cfg = EVENTS[id];
    if (!cfg) { sec.hidden = true; shownFor = null; return; }
    if (shownFor === id) return;
    shownFor = id;
    sec.hidden = true; // revealed when a figure loads
    var main = document.getElementById("svMain"), more = document.getElementById("svMore");
    main.textContent = ""; more.textContent = "";
    main.appendChild(figure(cfg, cfg.main, true));
    cfg.more.forEach(function (f) { more.appendChild(figure(cfg, f, false)); });
  }

  window.addEventListener("hashchange", render);
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "evSel") setTimeout(render, 0); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", render); else render();
})();
