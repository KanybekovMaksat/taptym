// Runs before paint: the 3D film needs WebGL2 and a visitor who has not asked for less motion. Everyone else gets the photo page.
(function () {
  var ok = false;
  try { ok = !matchMedia('(prefers-reduced-motion: reduce)').matches && !!document.createElement('canvas').getContext('webgl2'); } catch (e) { ok = false; }
  if (ok) document.documentElement.classList.add('film');
})();
