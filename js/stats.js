// ============================================================
// ESPAÑA EN GUERRA — Cálculo de poder y estadísticas
// ============================================================

/**
 * Normalización logarítmica de un valor a escala 0-100.
 * Evita que valores extremos (megaciudades o municipios extensos)
 * dominen el resultado.
 *
 * @param {number} valor - Valor real (población o superficie)
 * @param {number} min - Mínimo del conjunto
 * @param {number} max - Máximo del conjunto
 * @returns {number} Valor normalizado entre 0 y 100
 */
function normalizarLogaritmico(valor, min, max) {
  if (!valor || valor <= 0) return 0;
  if (!min || !max || min >= max) return 50;

  const logMin = Math.log10(min);
  const logMax = Math.log10(max);
  const logValor = Math.log10(valor);

  const norm = (logValor - logMin) / (logMax - logMin);
  return Math.round(Math.max(0, Math.min(100, norm * 100)));
}

/**
 * Genera un valor de suerte (SUE) aleatorio uniforme entre 0 y 100.
 * Se genera una vez por municipio y batalla.
 *
 * @returns {number} Suerte entre 0 y 100
 */
function generarSuerte() {
  return Math.round(Math.random() * 100);
}

/**
 * Genera una bonificación (BON) aleatoria según la tabla de probabilidades.
 *
 * ×0,8 | 5 %
 * ×0,9 | 15 %
 * ×1,0 | 40 %
 * ×1,1 | 25 %
 * ×1,2 | 10 %
 * ×1,5 | 5 %
 *
 * @returns {number} Multiplicador
 */
function generarBonificacion() {
  const r = Math.random() * 100;
  if (r < 5) return 0.8;
  if (r < 20) return 0.9;   // 5 + 15
  if (r < 60) return 1.0;   // 20 + 40
  if (r < 85) return 1.1;   // 60 + 25
  if (r < 95) return 1.2;   // 85 + 10
  return 1.5;               // 95 + 5
}

/**
 * Calcula el poder final de un municipio para una batalla.
 *
 * PODER_BASE = (POB_norm × 0,40) + (SUP_norm × 0,20) + (SUE × 0,40)
 * PODER_FINAL = PODER_BASE × BON
 *
 * @param {number} pobNorm - Población normalizada (0-100)
 * @param {number} supNorm - Superficie normalizada (0-100)
 * @param {number} sue - Suerte generada para esta batalla (0-100)
 * @param {number} bon - Bonificación generada para esta batalla
 * @returns {number} Poder final redondeado a 1 decimal
 */
function calcularPoderFinal(pobNorm, supNorm, sue, bon) {
  const poderBase = pobNorm * 0.40 + supNorm * 0.20 + sue * 0.40;
  const poderFinal = poderBase * bon;
  return Math.round(poderFinal * 10) / 10;
}

/**
 * Calcula los mínimos y máximos de población y superficie del conjunto.
 */
function calcularRangos(municipios) {
  const poblaciones = municipios.map(m => m.population || 0).filter(v => v > 0);
  const superficies = municipios.map(m => m.surface || 0).filter(v => v > 0);

  return {
    pobMin: poblaciones.length ? Math.min(...poblaciones) : 1,
    pobMax: poblaciones.length ? Math.max(...poblaciones) : 1,
    supMin: superficies.length ? Math.min(...superficies) : 1,
    supMax: superficies.length ? Math.max(...superficies) : 1,
  };
}

window.normalizarLogaritmico = normalizarLogaritmico;
window.generarSuerte = generarSuerte;
window.generarBonificacion = generarBonificacion;
window.calcularPoderFinal = calcularPoderFinal;
window.calcularRangos = calcularRangos;
