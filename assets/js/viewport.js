(function () {
  "use strict";
  // visualViewport segue tastiera e barre del browser; lo zoom resta nativo.
  let scheduled = 0;
  function update() {
    scheduled = 0;
    const viewport = window.visualViewport;
    const unscaled = viewport && Math.abs(viewport.scale - 1) < 0.01;
    const height = unscaled ? viewport.height : window.innerHeight;
    const top = unscaled ? viewport.offsetTop : 0;
    const style = document.documentElement.style;
    style.setProperty("--app-viewport-height", `${Math.round(height)}px`);
    style.setProperty("--app-viewport-top", `${Math.max(0, Math.round(top))}px`);
  }
  function schedule() {
    if (!scheduled) scheduled = window.requestAnimationFrame(update);
  }
  window.addEventListener("resize", schedule, { passive: true });
  window.visualViewport?.addEventListener("resize", schedule, { passive: true });
  window.visualViewport?.addEventListener("scroll", schedule, { passive: true });
  update();
})();
