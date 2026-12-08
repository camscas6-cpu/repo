// ============================================================
// ESPAÑA EN GUERRA — Persistencia del campeonato (LocalStorage)
// ============================================================

const STORAGE_KEY = "espanaenguerra_v6";
const VERSION = 6;

function esObjeto(valor) {
  return Boolean(valor) && typeof valor === "object" && !Array.isArray(valor);
}

function validarEstructuraCampeonato(campeonato) {
  if (!esObjeto(campeonato)) {
    throw new Error("La partida no contiene un campeonato válido.");
  }
  if (!Array.isArray(campeonato.grupos) || campeonato.grupos.length !== 13) {
    throw new Error("El campeonato debe tener 13 grupos.");
  }
  const totalPaises = campeonato.totalPaises;
  if (!Number.isSafeInteger(totalPaises) || totalPaises < 52) {
    throw new Error("El campeonato debe registrar al menos 52 países.");
  }
  const base = Math.floor(totalPaises / campeonato.grupos.length);
  const resto = totalPaises % campeonato.grupos.length;

  const ids = new Set();
  campeonato.grupos.forEach((grupo, indiceGrupo) => {
    if (!esObjeto(grupo) || !Array.isArray(grupo.participantes)) {
      throw new Error(`El grupo ${indiceGrupo + 1} no es válido.`);
    }
    const paisesEsperados = base + (indiceGrupo < resto ? 1 : 0);
    if (grupo.participantes.length !== paisesEsperados) {
      throw new Error(`El grupo ${indiceGrupo + 1} debe tener ${paisesEsperados} países.`);
    }
    grupo.participantes.forEach(id => {
      const clave = String(id);
      if (!clave.trim() || ids.has(clave)) {
        throw new Error(`El país ${clave} está duplicado o no es válido.`);
      }
      ids.add(clave);
    });
    if (!Array.isArray(grupo.batallas) || grupo.batallas.length !== 2) {
      throw new Error(`El grupo ${indiceGrupo + 1} debe tener 2 batallas.`);
    }
    grupo.batallas.forEach((batalla, indiceBatalla) => {
      if (!esObjeto(batalla) || !Array.isArray(batalla.participantes)) {
        throw new Error(`La batalla ${indiceBatalla + 1} del grupo ${indiceGrupo + 1} no es válida.`);
      }
      const esperados = indiceBatalla === 0
        ? Math.ceil(grupo.participantes.length / 2)
        : Math.floor(grupo.participantes.length / 2);
      if (batalla.participantes.length !== esperados) {
        throw new Error(`La batalla ${batalla.id || indiceBatalla + 1} debe tener ${esperados} países.`);
      }
      const participantes = new Set(batalla.participantes.map(String));
      if (participantes.size !== batalla.participantes.length) {
        throw new Error(`La batalla ${batalla.id || indiceBatalla + 1} contiene países duplicados.`);
      }
    });
  });

  if (ids.size !== totalPaises) {
    throw new Error(`El campeonato debe contener ${totalPaises} países y contiene ${ids.size}.`);
  }
  if (!esObjeto(campeonato.preliminar) || !Array.isArray(campeonato.preliminar.enfrentamientos)) {
    throw new Error("La fase preliminar del campeonato no es válida.");
  }
  if (!esObjeto(campeonato.ronda64)) {
    throw new Error("La ronda de 64 del campeonato no es válida.");
  }

  return campeonato;
}

function estadoInicial(campeonato) {
  return {
    version: VERSION,
    campeonato: validarEstructuraCampeonato(campeonato),
    historial: [],
    ultimaBatalla: null,
    partidosTotales: 0,
    pantallaBatallaLimpiada: false,
    introVista: false,
    configuracion: {
      evitarRepetidosConsecutivos: true,
      emparejamientosRivales: false,
    },
    creado: new Date().toISOString(),
  };
}

function prepararPartidaImportada(estado) {
  if (!esObjeto(estado)) {
    throw new Error("El archivo no contiene una partida válida.");
  }
  if (estado.version !== VERSION) {
    throw new Error(`Versión de partida no compatible (se esperaba ${VERSION}).`);
  }

  validarEstructuraCampeonato(estado.campeonato);

  if (!Array.isArray(estado.historial)) {
    throw new Error("El historial de la partida no es válido.");
  }
  if (estado.historial.some(item => !esObjeto(item))) {
    throw new Error("El historial contiene resultados no válidos.");
  }

  estado.partidosTotales = estado.partidosTotales == null
    ? estado.historial.length
    : Number(estado.partidosTotales);
  if (!Number.isSafeInteger(estado.partidosTotales) || estado.partidosTotales < 0) {
    throw new Error("El total de partidos no es válido.");
  }

  if (estado.ultimaBatalla != null && !esObjeto(estado.ultimaBatalla)) {
    throw new Error("El último resultado de la partida no es válido.");
  }
  if (!esObjeto(estado.configuracion)) estado.configuracion = {};
  if (typeof estado.configuracion.evitarRepetidosConsecutivos !== "boolean") {
    estado.configuracion.evitarRepetidosConsecutivos = true;
  }
  if (typeof estado.configuracion.emparejamientosRivales !== "boolean") {
    estado.configuracion.emparejamientosRivales = false;
  }
  if (typeof estado.pantallaBatallaLimpiada !== "boolean") {
    estado.pantallaBatallaLimpiada = false;
  }
  if (typeof estado.introVista !== "boolean") {
    estado.introVista = Boolean(estado.partidosTotales > 0);
  }

  return estado;
}

const Storage = {
  /**
   * Carga el estado desde LocalStorage. Las partidas de versiones anteriores
   * se descartan porque la liga permanente se sustituyó por el campeonato.
   */
  cargar() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const estado = JSON.parse(raw);
      if (!esObjeto(estado) || estado.version !== VERSION) return null;
      validarEstructuraCampeonato(estado.campeonato);
      if (!Array.isArray(estado.historial)) return null;
      if (!esObjeto(estado.configuracion)) estado.configuracion = {};
      if (typeof estado.configuracion.emparejamientosRivales !== "boolean") {
        estado.configuracion.emparejamientosRivales = false;
      }
      return estado;
    } catch (error) {
      console.warn("[Storage] Error al leer LocalStorage:", error);
      return null;
    }
  },

  guardar(estado) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
      return true;
    } catch (error) {
      console.warn("[Storage] No se pudo guardar en LocalStorage:", error);
      return false;
    }
  },

  reiniciar() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.warn("[Storage] No se pudo reiniciar LocalStorage:", error);
    }
  },

  prepararPartidaImportada,
};

window.Storage = Storage;
window.estadoInicial = estadoInicial;
window.STORAGE_KEY = STORAGE_KEY;
window.CAMPEONATO_STORAGE_VERSION = VERSION;
