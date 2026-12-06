// ============================================================
// ESPAÑA EN GUERRA — Persistencia (LocalStorage)
// ============================================================

const STORAGE_KEY = "espanaenguerra_v3";
const VERSION = 3;

/**
 * Estructura inicial del estado de la competición.
 * Incluye rangos de población y superficie para normalización.
 */
function estadoInicial(municipios, rangos) {
  return {
    version: VERSION,
    episodio: 1,
    partidosTotales: 0,
    rangos: rangos,
    municipios: municipios.map(m => ({
      id: m.id,
      nombre: m.name,
      provincia: m.province,
      comunidad: m.autonomousCommunity,
      poblacion: m.population,
      superficie: m.surface,
      provisional: m.provisional,
      partidosJugados: 0,
      victorias: 0,
      empates: 0,
      derrotas: 0,
      puntos: 0,
    })),
    historial: [],
    ultimaBatalla: null,
    configuracion: {
      evitarRepetidosConsecutivos: true,
    },
  };
}

const Storage = {
  /**
   * Carga el estado desde LocalStorage. Si no existe o está corrupto,
   * devuelve null para que el llamante cree uno nuevo.
   */
  cargar() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const estado = JSON.parse(raw);
      if (!estado || estado.version !== VERSION) return null;
      return estado;
    } catch (e) {
      console.warn("[Storage] Error al leer LocalStorage:", e);
      return null;
    }
  },

  /**
   * Guarda el estado completo en LocalStorage.
   */
  guardar(estado) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
    } catch (e) {
      console.warn("[Storage] No se pudo guardar en LocalStorage:", e);
    }
  },

  /**
   * Reinicia el estado borrando LocalStorage.
   */
  reiniciar() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      console.warn("[Storage] No se pudo reiniciar LocalStorage:", e);
    }
  },
};

window.Storage = Storage;
window.estadoInicial = estadoInicial;
window.STORAGE_KEY = STORAGE_KEY;
