// ============================================================
// ESPAÑA EN GUERRA — Motor de batallas (nuevo sistema de poder)
// ============================================================

/**
 * Selecciona dos municipios distintos al azar de una lista,
 * evitando repetir el último enfrentamiento si se indica.
 *
 * @param {Array} municipios - Lista de municipios disponibles
 * @param {object} ultimaBatalla - Última batalla (con ids de los participantes)
 * @param {boolean} evitarRepetidos
 * @returns {Array<[municipio, municipio]>|null}
 */
function seleccionarAleatorios(municipios, ultimaBatalla, evitarRepetidos = true) {
  if (!municipios || municipios.length < 2) return null;

  const indices = municipios.map((_, i) => i);
  // Mezcla Fisher-Yates simple
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  let a = municipios[indices[0]];
  let b = municipios[indices[1]];

  if (evitarRepetidos && ultimaBatalla) {
    const idsUlt = new Set([
      ultimaBatalla.municipioA?.id,
      ultimaBatalla.municipioB?.id,
    ]);
    const mismoPar = idsUlt.has(a.id) && idsUlt.has(b.id);

    if (mismoPar && municipios.length > 2) {
      const alternativas = municipios.filter(m => m.id !== a.id && m.id !== b.id);
      if (alternativas.length > 0) {
        b = alternativas[Math.floor(Math.random() * alternativas.length)];
      }
    }
  }

  return [a, b];
}

/**
 * Filtra municipios por comunidad autónoma.
 */
function filtrarPorComunidad(municipios, comunidad) {
  return municipios.filter(m => m.autonomousCommunity === comunidad);
}

/**
 * Filtra municipios por provincia.
 */
function filtrarPorProvincia(municipios, provincia) {
  return municipios.filter(m => m.province === provincia);
}

/**
 * Divide municipios en "pequeños" (< umbral población) y "grandes" (>= umbral).
 * Para la batalla especial pequeño vs grande.
 */
function separarPorTamano(municipios, umbralPoblacion = 50000) {
  const pequenos = municipios.filter(m => (m.population || 0) < umbralPoblacion);
  const grandes = municipios.filter(m => (m.population || 0) >= umbralPoblacion);
  return { pequenos, grandes };
}

/**
 * Prepara los datos de batalla para dos municipios:
 * calcula normalizaciones, genera suerte y bonificación,
 * y obtiene el poder final de cada uno.
 *
 * @param {object} munA - Municipio A (con population y surface)
 * @param {object} munB - Municipio B (con population y surface)
 * @param {object} rangos - { pobMin, pobMax, supMin, supMax }
 * @returns {object} Datos preparados para ambos municipios
 */
function prepararDatosBatalla(munA, munB, rangos) {
  // Validación defensiva: asegurar que rangos existe
  const r = rangos || { pobMin: 1, pobMax: 1, supMin: 1, supMax: 1 };

  // Validación defensiva: asegurar valores numéricos válidos
  const popA = Number(munA.population) || 1;
  const supA = Number(munA.surface) || 1;
  const popB = Number(munB.population) || 1;
  const supB = Number(munB.surface) || 1;

  const pobANorm = window.normalizarLogaritmico(popA, r.pobMin, r.pobMax);
  const supANorm = window.normalizarLogaritmico(supA, r.supMin, r.supMax);
  const sueA = window.generarSuerte();
  const bonA = window.generarBonificacion();
  const poderA = window.calcularPoderFinal(pobANorm, supANorm, sueA, bonA);

  const pobBNorm = window.normalizarLogaritmico(popB, r.pobMin, r.pobMax);
  const supBNorm = window.normalizarLogaritmico(supB, r.supMin, r.supMax);
  const sueB = window.generarSuerte();
  const bonB = window.generarBonificacion();
  const poderB = window.calcularPoderFinal(pobBNorm, supBNorm, sueB, bonB);

  return {
    municipioA: {
      pobNorm: pobANorm,
      supNorm: supANorm,
      sue: sueA,
      bon: bonA,
      poder: poderA,
    },
    municipioB: {
      pobNorm: pobBNorm,
      supNorm: supBNorm,
      sue: sueB,
      bon: bonB,
      poder: poderB,
    },
  };
}

/**
 * Resuelve una batalla según el poder final. Si ambos poderes son iguales, hay empate.
 *
 * @param {number} poderA - Poder final del municipio A
 * @param {number} poderB - Poder final del municipio B
 * @returns {object} Resultado de la batalla
 */
function resolverBatalla(poderA, poderB) {
  const diferencia = poderA - poderB;
  const ganador = diferencia > 0 ? 'A' : diferencia < 0 ? 'B' : null;
  const margen = Math.abs(diferencia);

  return {
    ganador,
    margen: Math.round(margen * 10) / 10,
    diferenciaPoder: diferencia,
    sorpresa: false,
  };
}

window.seleccionarAleatorios = seleccionarAleatorios;
window.filtrarPorComunidad = filtrarPorComunidad;
window.filtrarPorProvincia = filtrarPorProvincia;
window.separarPorTamano = separarPorTamano;
window.prepararDatosBatalla = prepararDatosBatalla;
window.resolverBatalla = resolverBatalla;
