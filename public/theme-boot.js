/* Concurso Legacy — aplica a aparência em cache antes do primeiro paint (evita "flash" de tema).
   Só valores conhecidos são aceitos; a conta (servidor) continua sendo a fonte da verdade. */
(function () {
  try {
    var raw = window.localStorage.getItem('cl.appearance.v1:last');
    if (!raw) return;
    var a = (JSON.parse(raw) || {}).a || {};
    var ok = {
      theme: ['reino-legacy', 'investigacao'],
      density: ['comfortable', 'compact'],
      fontScale: ['small', 'normal', 'large', 'extraLarge'],
      fontMode: ['thematic', 'readable'],
      contrast: ['standard', 'high'],
    };
    var root = document.documentElement;
    for (var k in ok) if (ok[k].indexOf(a[k]) >= 0) root.dataset[k] = a[k];
    if (typeof a.textures === 'boolean') root.dataset.textures = String(a.textures && a.contrast !== 'high');
    if (typeof a.animations === 'boolean') root.dataset.animations = String(a.animations);
    if (typeof a.reducedMotion === 'boolean') root.dataset.reducedMotion = String(a.reducedMotion);
  } catch (e) {
    /* armazenamento bloqueado ou cache inválido: mantém o padrão */
  }
})();
