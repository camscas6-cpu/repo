// ============================================================
// ESPAÑA EN GUERRA — Motor del campeonato KING OF THE WORLD
// ============================================================
// Fases: clasificación (13 grupos × 2 batallas), preliminar (13 duelos),
// repesca (1 duelo) y eliminatorias.
// Las funciones son puras: reciben y devuelven el estado del campeonato.

(function (global) {
  "use strict";

  const CONFIG = Object.freeze({
    GRUPOS: 13,
    BATALLAS_POR_GRUPO: 2,
    CLASIFICADOS_POR_BATALLA: 3,
    DIRECTOS_POR_BATALLA: 2,
    PRELIMINARES: 13,
    DIRECTOS_PRELIMINAR: 11,
    RONDA_64: 64,
    POT_1: 26,
    POT_2: 26,
    POT_3: 12,
    PARTIDOS_RONDA_64: 32,
    PARTIDOS_ELIMINATORIAS: 63,
    PARTIDOS_BRACKET: 64,
  });

  const FASES = Object.freeze({
    CLASIFICACION: "clasificacion",
    PRELIMINAR: "preliminar",
    REPESCA: "repesca",
    RONDA_64: "ronda64",
    FINALIZADO: "finalizado",
  });

  // Orden de juego y de visualización. El tercer puesto se disputa antes de la final.
  const RONDAS_BRACKET = Object.freeze([
    { id: "r64", nombre: "ROUND OF 64", partidos: 32 },
    { id: "r32", nombre: "ROUND OF 32", partidos: 16 },
    { id: "r16", nombre: "ROUND OF 16", partidos: 8 },
    { id: "qf", nombre: "QUARTER-FINAL", partidos: 4 },
    { id: "sf", nombre: "SEMI-FINAL", partidos: 2 },
    { id: "third", nombre: "THIRD PLACE", partidos: 1 },
    { id: "final", nombre: "FINAL", partidos: 1 },
  ]);

  function crearAleatorio(semilla) {
    let valor = semilla >>> 0;
    return function random() {
      valor += 0x6D2B79F5;
      let siguiente = valor;
      siguiente = Math.imul(siguiente ^ (siguiente >>> 15), siguiente | 1);
      siguiente ^= siguiente + Math.imul(siguiente ^ (siguiente >>> 7), siguiente | 61);
      return ((siguiente ^ (siguiente >>> 14)) >>> 0) / 4294967296;
    };
  }

  function barajar(lista, random) {
    const copia = lista.slice();
    for (let i = copia.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  // ----------------------------------------------------------
  // Bracket de eliminatorias
  // ----------------------------------------------------------

  function claveBatalla(grupoId, numero) {
    return `G${String(grupoId).padStart(2, "0")}-B${numero}`;
  }

  function crearFuenteGrupo(tipo, grupoId, numero) {
    const clave = claveBatalla(grupoId, numero);
    return {
      tipo,
      pote: tipo === "grupoGanador" ? 1 : 2,
      grupoId,
      numero,
      claveGrupo: clave,
      etiqueta: `${tipo === "grupoGanador" ? "Winner" : "Runner-up"} ${clave}`,
    };
  }

  function crearFuentePartido(tipo, partidoId) {
    return {
      tipo,
      pote: null,
      partidoId,
      etiqueta: `${tipo === "ganador" ? "Winner" : "Loser"} ${partidoId}`,
    };
  }

  function crearPartidoBracket(id, ronda, indice, fuenteA, fuenteB) {
    return {
      id,
      ronda,
      indice,
      a: null,
      b: null,
      fuenteA,
      fuenteB,
      estado: "pendiente",
      resultado: null,
      destinoGanador: null,
      destinoPerdedor: null,
    };
  }

  function crearPartidosDeGanadores(rondaId, anterior, prefijo) {
    const partidos = [];
    for (let indice = 0; indice < anterior.partidos.length / 2; indice += 1) {
      const origenA = anterior.partidos[indice * 2];
      const origenB = anterior.partidos[indice * 2 + 1];
      partidos.push(crearPartidoBracket(
        `${prefijo}-${String(indice + 1).padStart(2, "0")}`,
        rondaId,
        indice,
        crearFuentePartido("ganador", origenA.id),
        crearFuentePartido("ganador", origenB.id)
      ));
    }
    return partidos;
  }

  function crearBracket(campeonato) {
    const random = crearAleatorio((Number(campeonato.semilla) ^ 0xB5297A4D) >>> 0);
    const fuentesGrupo = [];
    campeonato.grupos.forEach(grupo => {
      grupo.batallas.forEach(batalla => {
        fuentesGrupo.push({
          grupoId: grupo.id,
          numero: batalla.numero,
          clave: claveBatalla(grupo.id, batalla.numero),
        });
      });
    });
    if (fuentesGrupo.length !== CONFIG.POT_1) {
      throw new Error(`El bracket necesita ${CONFIG.POT_1} ganadores de grupo y hay ${fuentesGrupo.length}.`);
    }

    const pot1 = barajar(fuentesGrupo, random)
      .map(fuente => crearFuenteGrupo("grupoGanador", fuente.grupoId, fuente.numero));
    const pot2 = barajar(fuentesGrupo, random)
      .map(fuente => crearFuenteGrupo("grupoSegundo", fuente.grupoId, fuente.numero));

    const partidosR64 = [];

    // 12 cruces Bombo 1 vs Bombo 3 (11 directos de preliminar + 1 repesca).
    for (let indice = 0; indice < CONFIG.POT_3; indice += 1) {
      const esRepesca = indice === CONFIG.POT_3 - 1;
      partidosR64.push(crearPartidoBracket(
        `R64-${String(indice + 1).padStart(2, "0")}`,
        "r64",
        indice,
        pot1[indice],
        {
          tipo: esRepesca ? "repesca" : "preliminar",
          pote: 3,
          etiqueta: esRepesca ? "Repechage winner" : "Preliminary qualifier",
        }
      ));
    }

    // 14 cruces Bombo 1 vs Bombo 2, evitando revanchas en la ronda de 64.
    const disponibles = pot2.slice();
    const emparejados = [];
    for (let indice = 0; indice < 14; indice += 1) {
      const origenP1 = pot1[CONFIG.POT_3 + indice];
      let elegido = disponibles.findIndex(fuente => fuente.claveGrupo !== origenP1.claveGrupo);
      if (elegido < 0) elegido = 0;
      emparejados.push(disponibles.splice(elegido, 1)[0]);
    }
    for (let indice = 0; indice < emparejados.length; indice += 1) {
      partidosR64.push(crearPartidoBracket(
        `R64-${String(CONFIG.POT_3 + indice + 1).padStart(2, "0")}`,
        "r64",
        CONFIG.POT_3 + indice,
        pot1[CONFIG.POT_3 + indice],
        emparejados[indice]
      ));
    }

    // 6 cruces Bombo 2 vs Bombo 2. Cada batalla de grupo aporta un segundo
    // distinto, así que estos cruces nunca repiten la misma batalla.
    for (let indice = 0; indice < 6; indice += 1) {
      partidosR64.push(crearPartidoBracket(
        `R64-${String(CONFIG.POT_3 + 14 + indice + 1).padStart(2, "0")}`,
        "r64",
        CONFIG.POT_3 + 14 + indice,
        disponibles[indice * 2],
        disponibles[indice * 2 + 1]
      ));
    }

    const ronda64 = { id: "r64", nombre: "ROUND OF 64", partidos: partidosR64 };
    const ronda32 = {
      id: "r32",
      nombre: "ROUND OF 32",
      partidos: crearPartidosDeGanadores("r32", ronda64, "R32"),
    };
    const ronda16 = {
      id: "r16",
      nombre: "ROUND OF 16",
      partidos: crearPartidosDeGanadores("r16", ronda32, "R16"),
    };
    const cuartos = {
      id: "qf",
      nombre: "QUARTER-FINAL",
      partidos: crearPartidosDeGanadores("qf", ronda16, "QF"),
    };
    const semifinales = {
      id: "sf",
      nombre: "SEMI-FINAL",
      partidos: crearPartidosDeGanadores("sf", cuartos, "SF"),
    };
    const final = {
      id: "final",
      nombre: "FINAL",
      partidos: [crearPartidoBracket(
        "FINAL",
        "final",
        0,
        crearFuentePartido("ganador", semifinales.partidos[0].id),
        crearFuentePartido("ganador", semifinales.partidos[1].id)
      )],
    };
    const tercerPuesto = {
      id: "third",
      nombre: "THIRD PLACE",
      partidos: [crearPartidoBracket(
        "THIRD",
        "third",
        0,
        crearFuentePartido("perdedor", semifinales.partidos[0].id),
        crearFuentePartido("perdedor", semifinales.partidos[1].id)
      )],
    };

    const rondas = [ronda64, ronda32, ronda16, cuartos, semifinales, tercerPuesto, final];

    const enlazar = (ronda, siguiente) => {
      ronda.partidos.forEach((partido, indice) => {
        partido.destinoGanador = {
          partidoId: siguiente.partidos[Math.floor(indice / 2)].id,
          lado: indice % 2,
        };
      });
    };
    enlazar(ronda64, ronda32);
    enlazar(ronda32, ronda16);
    enlazar(ronda16, cuartos);
    enlazar(cuartos, semifinales);
    semifinales.partidos.forEach((partido, indice) => {
      partido.destinoGanador = { partidoId: "FINAL", lado: indice };
      partido.destinoPerdedor = { partidoId: "THIRD", lado: indice };
    });

    return {
      estado: "pendiente",
      semilla: Number(campeonato.semilla) >>> 0,
      rondas,
      clasificados: [],
      campeon: null,
      subcampeon: null,
      tercero: null,
      cuarto: null,
    };
  }

  function buscarRondaBracket(bracket, rondaId) {
    if (!bracket || !Array.isArray(bracket.rondas)) return null;
    return bracket.rondas.find(ronda => ronda.id === rondaId) || null;
  }

  function buscarPartidoBracket(bracket, partidoId) {
    if (!bracket || !Array.isArray(bracket.rondas)) return null;
    for (const ronda of bracket.rondas) {
      const indice = ronda.partidos.findIndex(partido => partido.id === partidoId);
      if (indice >= 0) return { partido: ronda.partidos[indice], ronda, indice };
    }
    return null;
  }

  function asignarLadoBracket(bracket, destino, pais) {
    if (!destino) return;
    const encontrado = buscarPartidoBracket(bracket, destino.partidoId);
    if (!encontrado) {
      throw new Error(`No se encontró el partido de destino ${destino.partidoId}.`);
    }
    encontrado.partido[destino.lado === 0 ? "a" : "b"] = String(pais);
  }

  function propagarPartidoBracket(bracket, partido) {
    if (!partido || !partido.resultado) return;
    asignarLadoBracket(bracket, partido.destinoGanador, partido.resultado.ganador);
    if (partido.destinoPerdedor) {
      asignarLadoBracket(bracket, partido.destinoPerdedor, partido.resultado.perdedor);
    }
  }

  function origenTerceros(campeonato) {
    const origenes = new Map();
    campeonato.grupos.forEach(grupo => {
      grupo.batallas.forEach(batalla => {
        if (batalla.resultado && batalla.resultado.tercero) {
          origenes.set(String(batalla.resultado.tercero), claveBatalla(grupo.id, batalla.numero));
        }
      });
    });
    return origenes;
  }

  function asignarTercerosBracket(campeonato, bracket) {
    const ronda64 = buscarRondaBracket(bracket, "r64");
    if (!ronda64) return;

    const huecos = [];
    ronda64.partidos.forEach(partido => {
      ["a", "b"].forEach(lado => {
        const fuente = lado === "a" ? partido.fuenteA : partido.fuenteB;
        if (fuente && (fuente.tipo === "preliminar" || fuente.tipo === "repesca")) {
          huecos.push({ partido, lado, fuente });
        }
      });
    });

    const origenes = origenTerceros(campeonato);
    const directos = Array.isArray(campeonato.preliminar.directos)
      ? campeonato.preliminar.directos.map(String)
      : [];
    const yaAsignados = new Set(
      huecos.map(hueco => hueco.partido[hueco.lado]).filter(Boolean).map(String)
    );

    for (const pais of directos) {
      if (yaAsignados.has(pais)) continue;
      const origen = origenes.get(pais);
      const libres = huecos.filter(hueco =>
        !hueco.partido[hueco.lado] && hueco.fuente.tipo === "preliminar"
      );
      const sinRevancha = libres.find(hueco => {
        const oponente = hueco.lado === "a" ? hueco.partido.fuenteB : hueco.partido.fuenteA;
        return !origen || !oponente || !oponente.claveGrupo || oponente.claveGrupo !== origen;
      });
      const destino = sinRevancha || libres[0];
      if (!destino) break;
      destino.partido[destino.lado] = pais;
      yaAsignados.add(pais);
    }

    const repesca = campeonato.preliminar.repesca;
    const ganadorRepesca = repesca && repesca.resultado
      ? String(repesca.resultado.ganador)
      : null;
    if (ganadorRepesca && !yaAsignados.has(ganadorRepesca)) {
      const libre = huecos.find(hueco =>
        !hueco.partido[hueco.lado] && hueco.fuente.tipo === "repesca"
      );
      if (libre) {
        libre.partido[libre.lado] = ganadorRepesca;
      }
    }
  }

  function actualizarBracket(campeonato) {
    if (!campeonato) return null;
    if (!campeonato.bracket) {
      campeonato.bracket = crearBracket(campeonato);
    }
    const bracket = campeonato.bracket;

    const resultadosGrupo = new Map();
    campeonato.grupos.forEach(grupo => {
      grupo.batallas.forEach(batalla => {
        resultadosGrupo.set(
          claveBatalla(grupo.id, batalla.numero),
          batalla.resultado || null
        );
      });
    });

    const rellenarFuente = (partido, lado) => {
      const fuente = lado === "a" ? partido.fuenteA : partido.fuenteB;
      if (!fuente) return;
      if (fuente.tipo === "grupoGanador" || fuente.tipo === "grupoSegundo") {
        const resultado = resultadosGrupo.get(fuente.claveGrupo);
        partido[lado] = resultado
          ? String(fuente.tipo === "grupoGanador" ? resultado.ganador : resultado.segundo)
          : null;
        return;
      }
      if (fuente.tipo === "ganador" || fuente.tipo === "perdedor") {
        const origen = buscarPartidoBracket(bracket, fuente.partidoId);
        if (origen && origen.partido.resultado) {
          partido[lado] = String(
            fuente.tipo === "ganador"
              ? origen.partido.resultado.ganador
              : origen.partido.resultado.perdedor
          );
        } else {
          partido[lado] = null;
        }
      }
    };

    bracket.rondas.forEach(ronda => {
      ronda.partidos.forEach(partido => {
        rellenarFuente(partido, "a");
        rellenarFuente(partido, "b");
      });
    });

    asignarTercerosBracket(campeonato, bracket);

    const clasificados = [];
    const ronda64 = buscarRondaBracket(bracket, "r64");
    if (ronda64) {
      ronda64.partidos.forEach(partido => {
        if (partido.a) clasificados.push(String(partido.a));
        if (partido.b) clasificados.push(String(partido.b));
      });
    }
    bracket.clasificados = clasificados.length === CONFIG.RONDA_64 &&
      new Set(clasificados).size === CONFIG.RONDA_64
      ? clasificados
      : [];

    const final = buscarPartidoBracket(bracket, "FINAL");
    if (final && final.partido.resultado) {
      bracket.campeon = String(final.partido.resultado.ganador);
      bracket.subcampeon = String(final.partido.resultado.perdedor);
    } else {
      bracket.campeon = null;
      bracket.subcampeon = null;
    }

    const tercero = buscarPartidoBracket(bracket, "THIRD");
    if (tercero && tercero.partido.resultado) {
      bracket.tercero = String(tercero.partido.resultado.ganador);
      bracket.cuarto = String(tercero.partido.resultado.perdedor);
    } else {
      bracket.tercero = null;
      bracket.cuarto = null;
    }

    const todosCompletados = bracket.rondas.every(ronda =>
      ronda.partidos.every(partido => partido.estado === "completada")
    );
    if (todosCompletados) {
      bracket.estado = "completado";
    } else if (bracket.clasificados.length === CONFIG.RONDA_64) {
      bracket.estado = "en_curso";
    } else {
      bracket.estado = "pendiente";
    }

    return bracket;
  }

  function asegurarBracket(campeonato) {
    if (!campeonato) return null;
    if (!campeonato.bracket) {
      campeonato.bracket = crearBracket(campeonato);
    }
    return actualizarBracket(campeonato);
  }

  function validarListaPaises(paises) {
    if (!Array.isArray(paises)) {
      throw new Error("La lista de países no es válida.");
    }
    if (paises.length < 2) {
      throw new Error("La lista de países debe contener al menos 2 países.");
    }
    const ids = paises.map(pais =>
      pais && pais.id != null ? String(pais.id).trim() : ""
    );
    if (ids.some(id => !id)) {
      throw new Error("La lista de países contiene identificadores no válidos.");
    }
    if (new Set(ids).size !== ids.length) {
      throw new Error("La lista de países contiene identificadores duplicados.");
    }
    return ids;
  }

  function obtenerTamanosGrupos(totalPaises) {
    const base = Math.floor(totalPaises / CONFIG.GRUPOS);
    const resto = totalPaises % CONFIG.GRUPOS;
    return Array.from(
      { length: CONFIG.GRUPOS },
      (_, indice) => base + (indice < resto ? 1 : 0)
    );
  }

  function crearBatalla(grupoId, numero, participantes) {
    const grupo = String(grupoId).padStart(2, "0");
    return {
      id: `G${grupo}-B${numero}`,
      grupoId,
      numero,
      participantes: participantes.slice(),
      estado: "pendiente",
      semilla: null,
      resultado: null,
    };
  }

  function crear(paises, opciones = {}) {
    const ids = validarListaPaises(paises);
    const tamanosGrupos = obtenerTamanosGrupos(ids.length);
    if (tamanosGrupos.some(tamano => tamano < 4)) {
      throw new Error("Se necesitan al menos 4 países por grupo para disputar ambas batallas.");
    }
    const semilla = Number.isFinite(opciones.semilla)
      ? (opciones.semilla >>> 0)
      : (Date.now() ^ Math.floor(Math.random() * 0xFFFFFFFF)) >>> 0;
    const random = crearAleatorio(semilla);
    const barajados = barajar(ids, random);
    const grupos = [];
    let inicio = 0;

    for (let indiceGrupo = 0; indiceGrupo < CONFIG.GRUPOS; indiceGrupo += 1) {
      const participantes = barajados.slice(inicio, inicio + tamanosGrupos[indiceGrupo]);
      inicio += tamanosGrupos[indiceGrupo];
      const orden = barajar(participantes, random);
      const participantesBatalla1 = Math.ceil(orden.length / 2);
      const batalla1 = orden.slice(0, participantesBatalla1);
      const batalla2 = orden.slice(participantesBatalla1);
      grupos.push({
        id: indiceGrupo + 1,
        participantes,
        batallas: [
          crearBatalla(indiceGrupo + 1, 1, batalla1),
          crearBatalla(indiceGrupo + 1, 2, batalla2),
        ],
      });
    }

    const campeonato = {
      version: 1,
      totalPaises: ids.length,
      semilla,
      fase: FASES.CLASIFICACION,
      grupos,
      preliminar: {
        estado: "pendiente",
        enfrentamientos: [],
        ranking: [],
        directos: [],
        repesca: {
          estado: "pendiente",
          paisA: null,
          paisB: null,
          resultado: null,
        },
      },
      ronda64: {
        estado: "pendiente",
        clasificados: [],
        directosClasificacion: [],
        directosPreliminar: [],
        repescaGanador: null,
      },
      batallaActual: null,
    };
    asegurarBracket(campeonato);
    return campeonato;
  }

  function totalBatallasClasificacion(campeonato) {
    return campeonato.grupos.reduce((total, grupo) => total + grupo.batallas.length, 0);
  }

  function batallasClasificacionCompletadas(campeonato) {
    return campeonato.grupos.reduce(
      (total, grupo) => total + grupo.batallas.filter(batalla => batalla.estado === "completada").length,
      0
    );
  }

  function obtenerSiguienteBatalla(campeonato) {
    if (!campeonato) return null;

    if (campeonato.fase === FASES.CLASIFICACION) {
      const total = totalBatallasClasificacion(campeonato);
      let indice = 0;
      for (const grupo of campeonato.grupos) {
        for (const batalla of grupo.batallas) {
          if (batalla.estado !== "completada") {
            return {
              tipo: FASES.CLASIFICACION,
              fase: FASES.CLASIFICACION,
              id: batalla.id,
              grupoId: grupo.id,
              numero: batalla.numero,
              participantes: batalla.participantes.slice(),
              completadas: batallasClasificacionCompletadas(campeonato),
              total,
            };
          }
          indice += 1;
        }
      }
      return null;
    }

    if (campeonato.fase === FASES.PRELIMINAR) {
      const total = campeonato.preliminar.enfrentamientos.length;
      const completadas = campeonato.preliminar.enfrentamientos.filter(
        enfrentamiento => enfrentamiento.estado === "completada"
      ).length;
      const enfrentamiento = campeonato.preliminar.enfrentamientos.find(
        item => item.estado !== "completada"
      );
      if (!enfrentamiento) return null;
      return {
        tipo: FASES.PRELIMINAR,
        fase: FASES.PRELIMINAR,
        id: enfrentamiento.id,
        participantes: [enfrentamiento.paisA, enfrentamiento.paisB],
        completadas,
        total,
      };
    }

    if (campeonato.fase === FASES.REPESCA) {
      if (campeonato.preliminar.repesca.estado === "completada") return null;
      return {
        tipo: FASES.REPESCA,
        fase: FASES.REPESCA,
        id: "REP",
        participantes: [
          campeonato.preliminar.repesca.paisA,
          campeonato.preliminar.repesca.paisB,
        ],
        completadas: 0,
        total: 1,
      };
    }

    if (campeonato.fase === FASES.RONDA_64) {
      const bracket = asegurarBracket(campeonato);
      for (const ronda of bracket.rondas) {
        const pendientes = ronda.partidos.filter(partido => partido.estado !== "completada");
        if (pendientes.length === 0) continue;

        const partido = pendientes.find(item => item.a && item.b);
        if (!partido) return null;
        return {
          tipo: "bracket",
          fase: FASES.RONDA_64,
          id: partido.id,
          ronda: ronda.id,
          rondaNombre: ronda.nombre,
          participantes: [String(partido.a), String(partido.b)],
          completadas: ronda.partidos.filter(item => item.estado === "completada").length,
          total: ronda.partidos.length,
        };
      }
    }

    return null;
  }

  function aplicarRivalidades(campeonato, parejas) {
    if (!campeonato || !Array.isArray(parejas)) return 0;
    let cambios = 0;

    if (campeonato.fase === FASES.PRELIMINAR) {
      const enfrentamientos = campeonato.preliminar.enfrentamientos;
      parejas.forEach(pareja => {
        if (!Array.isArray(pareja) || pareja.length !== 2) return;
        const [paisA, paisB] = pareja.map(String);
        const ubicacionA = encontrarPaisPreliminar(enfrentamientos, paisA);
        const ubicacionB = encontrarPaisPreliminar(enfrentamientos, paisB);
        if (
          !ubicacionA ||
          !ubicacionB ||
          ubicacionA.enfrentamiento === ubicacionB.enfrentamiento
        ) return;

        const ladoRivalA = ubicacionA.lado === "paisA" ? "paisB" : "paisA";
        const paisDesplazado = ubicacionA.enfrentamiento[ladoRivalA];
        ubicacionA.enfrentamiento[ladoRivalA] = ubicacionB.enfrentamiento[ubicacionB.lado];
        ubicacionB.enfrentamiento[ubicacionB.lado] = paisDesplazado;
        cambios += 1;
      });
    } else if (campeonato.fase === FASES.RONDA_64 && campeonato.bracket) {
      const ronda = campeonato.bracket.rondas.find(item =>
        item.partidos.some(partido => partido.estado !== "completada")
      );
      if (!ronda) return 0;

      parejas.forEach(pareja => {
        if (!Array.isArray(pareja) || pareja.length !== 2) return;
        const [paisA, paisB] = pareja.map(String);
        const ubicacionA = encontrarPaisBracket(ronda.partidos, paisA);
        const ubicacionB = encontrarPaisBracket(ronda.partidos, paisB);
        if (!ubicacionA || !ubicacionB || ubicacionA.partido === ubicacionB.partido) return;

        const ladoRivalA = ubicacionA.lado === "a" ? "b" : "a";
        const fuenteRivalA = ladoRivalA === "a" ? "fuenteA" : "fuenteB";
        const fuentePaisB = ubicacionB.lado === "a" ? "fuenteA" : "fuenteB";
        const valorDesplazado = ubicacionA.partido[ladoRivalA];
        const fuenteDesplazada = ubicacionA.partido[fuenteRivalA];

        ubicacionA.partido[ladoRivalA] = ubicacionB.partido[ubicacionB.lado];
        ubicacionA.partido[fuenteRivalA] = ubicacionB.partido[fuentePaisB];
        ubicacionB.partido[ubicacionB.lado] = valorDesplazado;
        ubicacionB.partido[fuentePaisB] = fuenteDesplazada;
        cambios += 1;
      });
    }

    return cambios;
  }

  function encontrarPaisPreliminar(enfrentamientos, id) {
    for (const enfrentamiento of enfrentamientos) {
      if (enfrentamiento.estado === "completada") continue;
      if (String(enfrentamiento.paisA) === id) {
        return { enfrentamiento, lado: "paisA" };
      }
      if (String(enfrentamiento.paisB) === id) {
        return { enfrentamiento, lado: "paisB" };
      }
    }
    return null;
  }

  function encontrarPaisBracket(partidos, id) {
    for (const partido of partidos) {
      if (partido.estado === "completada") continue;
      if (String(partido.a) === id) return { partido, lado: "a" };
      if (String(partido.b) === id) return { partido, lado: "b" };
    }
    return null;
  }

  function validarResultadoClasificacion(batalla, resultado) {
    if (!resultado || !Array.isArray(resultado.clasificacion)) {
      throw new Error(`La batalla ${batalla.id} no tiene una clasificación válida.`);
    }
    const clasificacion = resultado.clasificacion.map(String);
    if (clasificacion.length !== batalla.participantes.length) {
      throw new Error(`La clasificación de ${batalla.id} no incluye a todos los participantes.`);
    }
    if (new Set(clasificacion).size !== clasificacion.length) {
      throw new Error(`La clasificación de ${batalla.id} contiene países duplicados.`);
    }
    const participantes = new Set(batalla.participantes);
    if (clasificacion.some(id => !participantes.has(id))) {
      throw new Error(`La clasificación de ${batalla.id} contiene países ajenos a la batalla.`);
    }
    return clasificacion;
  }

  function registrarResultado(campeonato, descriptor, resultado) {
    if (!campeonato || !descriptor) {
      throw new Error("No hay una batalla pendiente que registrar.");
    }

    if (descriptor.tipo === FASES.CLASIFICACION) {
      let batalla = null;
      let grupo = null;
      for (const item of campeonato.grupos) {
        const encontrada = item.batallas.find(candidata => candidata.id === descriptor.id);
        if (encontrada) {
          batalla = encontrada;
          grupo = item;
          break;
        }
      }
      if (!batalla) throw new Error(`No se encontró la batalla ${descriptor.id}.`);
      if (batalla.estado === "completada") throw new Error(`La batalla ${batalla.id} ya está completada.`);

      const clasificacion = validarResultadoClasificacion(batalla, resultado);
      batalla.estado = "completada";
      batalla.semilla = resultado.semilla != null ? Number(resultado.semilla) : null;
      batalla.resultado = {
        clasificacion,
        ganador: clasificacion[0],
        segundo: clasificacion[1],
        tercero: clasificacion[2],
        eliminaciones: Array.isArray(resultado.eliminaciones) ? resultado.eliminaciones : [],
        duracion: Number(resultado.duracion) || 0,
        motivoFinal: resultado.motivoFinal || "elimination",
      };
      if (grupo && grupo.batallas.every(item => item.estado === "completada")) {
        // El grupo queda completo; no hace falta más estado.
      }
    } else if (descriptor.tipo === FASES.PRELIMINAR) {
      const enfrentamiento = campeonato.preliminar.enfrentamientos.find(
        item => item.id === descriptor.id
      );
      if (!enfrentamiento) throw new Error(`No se encontró el enfrentamiento ${descriptor.id}.`);
      if (enfrentamiento.estado === "completada") {
        throw new Error(`El enfrentamiento ${enfrentamiento.id} ya está completado.`);
      }
      if (!resultado || !resultado.ganador || !resultado.perdedor) {
        throw new Error(`El enfrentamiento ${enfrentamiento.id} no tiene un ganador válido.`);
      }
      const participantes = new Set([enfrentamiento.paisA, enfrentamiento.paisB]);
      if (!participantes.has(String(resultado.ganador)) || !participantes.has(String(resultado.perdedor))) {
        throw new Error(`El resultado de ${enfrentamiento.id} no corresponde a sus participantes.`);
      }
      enfrentamiento.estado = "completada";
      enfrentamiento.resultado = {
        ganador: String(resultado.ganador),
        perdedor: String(resultado.perdedor),
        duracion: Number(resultado.duracion) || 0,
        semilla: resultado.semilla != null ? Number(resultado.semilla) : null,
        motivoFinal: resultado.motivoFinal || "elimination",
      };
    } else if (descriptor.tipo === FASES.REPESCA) {
      const repesca = campeonato.preliminar.repesca;
      if (repesca.estado === "completada") throw new Error("La repesca ya está completada.");
      if (!resultado || !resultado.ganador || !resultado.perdedor) {
        throw new Error("La repesca no tiene un ganador válido.");
      }
      const participantes = new Set([repesca.paisA, repesca.paisB]);
      if (!participantes.has(String(resultado.ganador)) || !participantes.has(String(resultado.perdedor))) {
        throw new Error("El resultado de la repesca no corresponde a sus participantes.");
      }
      repesca.estado = "completada";
      repesca.resultado = {
        ganador: String(resultado.ganador),
        perdedor: String(resultado.perdedor),
        duracion: Number(resultado.duracion) || 0,
        semilla: resultado.semilla != null ? Number(resultado.semilla) : null,
        motivoFinal: resultado.motivoFinal || "elimination",
      };
    } else if (descriptor.tipo === "bracket") {
      const bracket = asegurarBracket(campeonato);
      const encontrado = buscarPartidoBracket(bracket, descriptor.id);
      if (!encontrado) throw new Error(`No se encontró el partido ${descriptor.id}.`);
      const partido = encontrado.partido;
      if (partido.estado === "completada") {
        throw new Error(`El partido ${partido.id} ya está completado.`);
      }
      if (
        !Array.isArray(descriptor.participantes) ||
        String(partido.a) !== String(descriptor.participantes[0]) ||
        String(partido.b) !== String(descriptor.participantes[1])
      ) {
        throw new Error(`Los participantes del partido ${partido.id} han cambiado.`);
      }
      if (!resultado || !resultado.ganador || !resultado.perdedor) {
        throw new Error(`El partido ${partido.id} no tiene un ganador válido.`);
      }
      const participantes = new Set([String(partido.a), String(partido.b)]);
      if (
        !participantes.has(String(resultado.ganador)) ||
        !participantes.has(String(resultado.perdedor)) ||
        String(resultado.ganador) === String(resultado.perdedor)
      ) {
        throw new Error(`El resultado de ${partido.id} no corresponde a sus participantes.`);
      }
      partido.estado = "completada";
      partido.semilla = resultado.semilla != null ? Number(resultado.semilla) : null;
      partido.resultado = {
        ganador: String(resultado.ganador),
        perdedor: String(resultado.perdedor),
        duracion: Number(resultado.duracion) || 0,
        semilla: resultado.semilla != null ? Number(resultado.semilla) : null,
        motivoFinal: resultado.motivoFinal || "elimination",
      };
      propagarPartidoBracket(bracket, partido);
    } else {
      throw new Error(`Tipo de batalla desconocido: ${descriptor.tipo}`);
    }

    avanzarFase(campeonato);
    return campeonato;
  }

  function reabrirResultado(campeonato, descriptor) {
    if (!campeonato || !descriptor) {
      throw new Error("No hay un resultado que se pueda rehacer.");
    }

    if (descriptor.tipo === FASES.CLASIFICACION) {
      let batalla = null;
      for (const grupo of campeonato.grupos) {
        batalla = grupo.batallas.find(item => item.id === descriptor.id) || null;
        if (batalla) break;
      }
      if (!batalla || batalla.estado !== "completada") {
        throw new Error(`No se puede reabrir la batalla ${descriptor.id}.`);
      }
      batalla.estado = "pendiente";
      batalla.resultado = null;
      batalla.semilla = null;
      campeonato.preliminar = {
        estado: "pendiente",
        enfrentamientos: [],
        ranking: [],
        directos: [],
        repesca: { estado: "pendiente", paisA: null, paisB: null, resultado: null },
      };
      campeonato.ronda64 = {
        estado: "pendiente",
        clasificados: [],
        directosClasificacion: [],
        directosPreliminar: [],
        repescaGanador: null,
      };
      campeonato.bracket = crearBracket(campeonato);
      campeonato.fase = FASES.CLASIFICACION;
    } else if (descriptor.tipo === FASES.PRELIMINAR) {
      const enfrentamiento = campeonato.preliminar.enfrentamientos.find(
        item => item.id === descriptor.id
      );
      if (!enfrentamiento || enfrentamiento.estado !== "completada") {
        throw new Error(`No se puede reabrir el enfrentamiento ${descriptor.id}.`);
      }
      enfrentamiento.estado = "pendiente";
      enfrentamiento.resultado = null;
      campeonato.preliminar.estado = "pendiente";
      campeonato.preliminar.repesca = {
        estado: "pendiente",
        paisA: campeonato.preliminar.repesca.paisA,
        paisB: campeonato.preliminar.repesca.paisB,
        resultado: null,
      };
      campeonato.ronda64 = {
        estado: "pendiente",
        clasificados: [],
        directosClasificacion: [],
        directosPreliminar: [],
        repescaGanador: null,
      };
      campeonato.bracket = crearBracket(campeonato);
      campeonato.fase = FASES.PRELIMINAR;
    } else if (descriptor.tipo === FASES.REPESCA) {
      const repesca = campeonato.preliminar.repesca;
      if (repesca.estado !== "completada") {
        throw new Error("No se puede reabrir la repesca.");
      }
      repesca.estado = "pendiente";
      repesca.resultado = null;
      campeonato.ronda64 = {
        estado: "pendiente",
        clasificados: [],
        directosClasificacion: [],
        directosPreliminar: [],
        repescaGanador: null,
      };
      campeonato.bracket = crearBracket(campeonato);
      campeonato.fase = FASES.REPESCA;
    } else if (descriptor.tipo === "bracket") {
      const encontrado = buscarPartidoBracket(asegurarBracket(campeonato), descriptor.id);
      if (!encontrado || encontrado.partido.estado !== "completada") {
        throw new Error(`No se puede reabrir el partido ${descriptor.id}.`);
      }
      encontrado.partido.estado = "pendiente";
      encontrado.partido.resultado = null;
      encontrado.partido.semilla = null;
      campeonato.fase = FASES.RONDA_64;
      actualizarBracket(campeonato);
    } else {
      throw new Error(`Tipo de batalla desconocido: ${descriptor.tipo}`);
    }

    return campeonato;
  }

  function construirPreliminar(campeonato) {
    const terceros = [];
    for (const grupo of campeonato.grupos) {
      for (const batalla of grupo.batallas) {
        if (!batalla.resultado || !batalla.resultado.tercero) {
          throw new Error(`Falta el tercer clasificado de ${batalla.id}.`);
        }
        terceros.push(String(batalla.resultado.tercero));
      }
    }
    if (terceros.length !== CONFIG.GRUPOS * CONFIG.BATALLAS_POR_GRUPO) {
      throw new Error(`Se esperaban 26 países para la preliminar y hay ${terceros.length}.`);
    }
    if (new Set(terceros).size !== terceros.length) {
      throw new Error("La preliminar contiene países duplicados.");
    }

    const random = crearAleatorio((campeonato.semilla ^ 0xA5A5A5A5) >>> 0);
    const orden = barajar(terceros, random);
    const enfrentamientos = [];
    for (let i = 0; i < orden.length; i += 2) {
      enfrentamientos.push({
        id: `P${String(enfrentamientos.length + 1).padStart(2, "0")}`,
        paisA: orden[i],
        paisB: orden[i + 1],
        estado: "pendiente",
        resultado: null,
      });
    }

    campeonato.preliminar = {
      estado: "pendiente",
      enfrentamientos,
      ranking: [],
      directos: [],
      repesca: {
        estado: "pendiente",
        paisA: null,
        paisB: null,
        resultado: null,
      },
    };
    campeonato.fase = FASES.PRELIMINAR;
    return campeonato;
  }

  function construirRepesca(campeonato) {
    const enfrentamientos = campeonato.preliminar.enfrentamientos;
    if (enfrentamientos.length !== CONFIG.PRELIMINARES) {
      throw new Error(`Se esperaban 13 enfrentamientos preliminares y hay ${enfrentamientos.length}.`);
    }
    if (enfrentamientos.some(item => item.estado !== "completada" || !item.resultado)) {
      throw new Error("Todavía hay enfrentamientos preliminares sin completar.");
    }

    const ranking = enfrentamientos.map(enfrentamiento => ({
      id: enfrentamiento.resultado.ganador,
      tiempo: Number(enfrentamiento.resultado.duracion) || 0,
      enfrentamiento: enfrentamiento.id,
    }));
    ranking.sort((a, b) => {
      if (a.tiempo !== b.tiempo) return a.tiempo - b.tiempo;
      return a.id.localeCompare(b.id);
    });
    ranking.forEach((item, indice) => {
      item.posicion = indice + 1;
    });

    const directos = ranking.slice(0, CONFIG.DIRECTOS_PRELIMINAR).map(item => item.id);
    const repescaParticipantes = ranking.slice(CONFIG.DIRECTOS_PRELIMINAR).map(item => item.id);
    if (repescaParticipantes.length !== 2) {
      throw new Error(`La repesca debe tener 2 países y tiene ${repescaParticipantes.length}.`);
    }

    campeonato.preliminar.ranking = ranking;
    campeonato.preliminar.directos = directos;
    campeonato.preliminar.estado = "completada";
    campeonato.preliminar.repesca = {
      estado: "pendiente",
      paisA: repescaParticipantes[0],
      paisB: repescaParticipantes[1],
      resultado: null,
    };
    campeonato.fase = FASES.REPESCA;
    return campeonato;
  }

  function construirRonda64(campeonato) {
    const directosClasificacion = [];
    for (const grupo of campeonato.grupos) {
      for (const batalla of grupo.batallas) {
        if (!batalla.resultado) {
          throw new Error(`Falta el resultado de ${batalla.id}.`);
        }
        directosClasificacion.push(batalla.resultado.ganador, batalla.resultado.segundo);
      }
    }
    const directosPreliminar = campeonato.preliminar.directos.slice();
    const repesca = campeonato.preliminar.repesca;
    if (repesca.estado !== "completada" || !repesca.resultado) {
      throw new Error("Falta el resultado de la repesca.");
    }
    const repescaGanador = repesca.resultado.ganador;
    const clasificados = [
      ...directosClasificacion,
      ...directosPreliminar,
      repescaGanador,
    ];
    if (clasificados.length !== CONFIG.RONDA_64) {
      throw new Error(`La ronda de 64 debe tener 64 países y tiene ${clasificados.length}.`);
    }
    if (new Set(clasificados).size !== clasificados.length) {
      throw new Error("La ronda de 64 contiene países duplicados.");
    }

    campeonato.ronda64 = {
      estado: "completada",
      clasificados,
      directosClasificacion,
      directosPreliminar,
      repescaGanador,
    };
    campeonato.fase = FASES.RONDA_64;
    return campeonato;
  }

  function avanzarFase(campeonato) {
    if (campeonato.fase === FASES.CLASIFICACION) {
      const batallas = campeonato.grupos.flatMap(grupo => grupo.batallas);
      if (batallas.every(batalla => batalla.estado === "completada")) {
        construirPreliminar(campeonato);
      }
    } else if (campeonato.fase === FASES.PRELIMINAR) {
      if (campeonato.preliminar.enfrentamientos.every(item => item.estado === "completada")) {
        construirRepesca(campeonato);
      }
    } else if (campeonato.fase === FASES.REPESCA) {
      if (campeonato.preliminar.repesca.estado === "completada") {
        construirRonda64(campeonato);
      }
    }
    const bracket = actualizarBracket(campeonato);
    if (campeonato.fase === FASES.RONDA_64 && bracket.estado === "completado") {
      campeonato.fase = FASES.FINALIZADO;
    }
    return campeonato;
  }

  function obtenerClasificadosDirectosClasificacion(campeonato) {
    const directos = [];
    for (const grupo of campeonato.grupos) {
      for (const batalla of grupo.batallas) {
        if (batalla.resultado) {
          directos.push(batalla.resultado.ganador, batalla.resultado.segundo);
        }
      }
    }
    return directos;
  }

  function obtenerTerceros(campeonato) {
    return campeonato.grupos
      .flatMap(grupo => grupo.batallas)
      .filter(batalla => batalla.resultado)
      .map(batalla => batalla.resultado.tercero);
  }

  function resumen(campeonato) {
    if (!campeonato) return null;
    const batallas = campeonato.grupos.flatMap(grupo => grupo.batallas);
    return {
      fase: campeonato.fase,
      grupos: campeonato.grupos.length,
      batallasClasificacion: batallas.length,
      batallasClasificacionCompletadas: batallas.filter(b => b.estado === "completada").length,
      directosClasificacion: obtenerClasificadosDirectosClasificacion(campeonato).length,
      terceros: obtenerTerceros(campeonato).length,
      enfrentamientosPreliminares: campeonato.preliminar.enfrentamientos.length,
      enfrentamientosPreliminaresCompletados: campeonato.preliminar.enfrentamientos.filter(
        e => e.estado === "completada"
      ).length,
      directosPreliminar: campeonato.preliminar.directos.length,
      repescaCompletada: campeonato.preliminar.repesca.estado === "completada",
      ronda64: campeonato.ronda64.clasificados.length,
    };
  }

  function validar(campeonato, paises) {
    const errores = [];
    if (!Array.isArray(paises)) {
      return { ok: false, errores: ["El catálogo de países no es válido."], conteos: {} };
    }
    const idsCatalogo = paises.map(pais =>
      pais && pais.id != null ? String(pais.id).trim() : ""
    );
    const idsEsperados = new Set(idsCatalogo);
    if (idsCatalogo.some(id => !id) || idsEsperados.size !== paises.length) {
      errores.push("El catálogo contiene identificadores no válidos o duplicados.");
    }
    if (!campeonato) {
      return { ok: false, errores: ["No hay estado de campeonato."], conteos: {} };
    }
    if (campeonato.totalPaises !== paises.length) {
      errores.push(`El campeonato registra ${campeonato.totalPaises} países y el catálogo tiene ${paises.length}.`);
    }
    if (!Array.isArray(campeonato.grupos)) {
      return { ok: false, errores: [...errores, "El campeonato no contiene grupos válidos."], conteos: {} };
    }
    if (campeonato.grupos.length !== CONFIG.GRUPOS) {
      errores.push(`Se esperaban 13 grupos y hay ${campeonato.grupos.length}.`);
    }

    const todos = [];
    const tamanosGrupos = obtenerTamanosGrupos(paises.length);
    let batallasClasificacion = 0;
    let batallasCompletadas = 0;
    const directosClasificacion = [];
    const terceros = [];

    campeonato.grupos.forEach((grupo, indiceGrupo) => {
      if (grupo.id !== indiceGrupo + 1) {
        errores.push(`El grupo ${indiceGrupo + 1} tiene un identificador inconsistente.`);
      }
      if (grupo.participantes.length !== tamanosGrupos[indiceGrupo]) {
        errores.push(`El grupo ${grupo.id} tiene ${grupo.participantes.length} países.`);
      }
      if (new Set(grupo.participantes).size !== grupo.participantes.length) {
        errores.push(`El grupo ${grupo.id} tiene países duplicados.`);
      }
      grupo.participantes.forEach(id => todos.push(String(id)));
      if (grupo.batallas.length !== CONFIG.BATALLAS_POR_GRUPO) {
        errores.push(`El grupo ${grupo.id} no tiene 2 batallas.`);
      }
      grupo.batallas.forEach(batalla => {
        batallasClasificacion += 1;
        const participantesBatalla1 = Math.ceil(grupo.participantes.length / 2);
        const esperado = batalla.numero === 1
          ? participantesBatalla1
          : Math.floor(grupo.participantes.length / 2);
        if (batalla.participantes.length !== esperado) {
          errores.push(`La batalla ${batalla.id} tiene ${batalla.participantes.length} países.`);
        }
        if (new Set(batalla.participantes).size !== batalla.participantes.length) {
          errores.push(`La batalla ${batalla.id} tiene países duplicados.`);
        }
        if (batalla.estado === "completada") {
          batallasCompletadas += 1;
          if (!batalla.resultado) {
            errores.push(`La batalla ${batalla.id} está completada sin resultado.`);
            return;
          }
          const clasificacion = batalla.resultado.clasificacion || [];
          if (clasificacion.length !== batalla.participantes.length) {
            errores.push(`La clasificación de ${batalla.id} está incompleta.`);
          }
          if (new Set(clasificacion).size !== clasificacion.length) {
            errores.push(`La clasificación de ${batalla.id} tiene duplicados.`);
          }
          directosClasificacion.push(batalla.resultado.ganador, batalla.resultado.segundo);
          terceros.push(batalla.resultado.tercero);
        }
      });
    });

    if (batallasClasificacion !== 26) {
      errores.push(`Se esperaban 26 batallas de clasificación y hay ${batallasClasificacion}.`);
    }
    if (new Set(todos).size !== todos.length) {
      errores.push("Hay países repetidos entre grupos.");
    }
    const idsEnGrupos = new Set(todos);
    if (todos.length !== paises.length || idsEnGrupos.size !== idsEsperados.size
      || [...idsEsperados].some(id => !idsEnGrupos.has(id))) {
      errores.push("Los grupos no contienen exactamente los países del catálogo.");
    }

    if (batallasCompletadas === 26) {
      if (directosClasificacion.length !== 52) {
        errores.push(`Se esperaban 52 clasificados directos y hay ${directosClasificacion.length}.`);
      }
      if (new Set(directosClasificacion).size !== directosClasificacion.length) {
        errores.push("Hay clasificados directos duplicados.");
      }
      if (terceros.length !== 26 || new Set(terceros).size !== 26) {
        errores.push("La lista de terceros clasificados no tiene 26 países únicos.");
      }
    }

    const preliminares = campeonato.preliminar.enfrentamientos;
    const preliminaresCompletados = preliminares.filter(item => item.estado === "completada");
    if (preliminares.length > 0 && preliminares.length !== 13) {
      errores.push(`Se esperaban 13 enfrentamientos preliminares y hay ${preliminares.length}.`);
    }
    const faseExigePreliminarCompleta =
      campeonato.fase === FASES.REPESCA || campeonato.fase === FASES.RONDA_64;
    if (faseExigePreliminarCompleta && preliminaresCompletados.length !== preliminares.length) {
      errores.push("Hay enfrentamientos preliminares sin completar.");
    }
    const ganadoresPreliminares = preliminaresCompletados.map(item => item.resultado && item.resultado.ganador);
    if (ganadoresPreliminares.some(id => !id)) {
      errores.push("Hay enfrentamientos preliminares sin ganador.");
    }

    if (preliminares.length === 13 && preliminaresCompletados.length === 13) {
      if (campeonato.preliminar.ranking.length !== 13) {
        errores.push("El ranking preliminar no tiene 13 países.");
      }
      if (campeonato.preliminar.directos.length !== 11) {
        errores.push(`Se esperaban 11 clasificados directos de la preliminar y hay ${campeonato.preliminar.directos.length}.`);
      }
    }

    if (campeonato.fase === FASES.RONDA_64) {
      const repesca = campeonato.preliminar.repesca;
      if (repesca.estado !== "completada" || !repesca.resultado) {
        errores.push("La repesca no está completada.");
      }
    }

    if (campeonato.fase === FASES.RONDA_64) {
      if (campeonato.ronda64.clasificados.length !== 64) {
        errores.push(`La ronda de 64 tiene ${campeonato.ronda64.clasificados.length} países.`);
      }
      if (new Set(campeonato.ronda64.clasificados).size !== campeonato.ronda64.clasificados.length) {
        errores.push("La ronda de 64 contiene países duplicados.");
      }
      const esperados = new Set([
        ...directosClasificacion,
        ...campeonato.preliminar.directos,
        campeonato.preliminar.repesca.resultado
          ? campeonato.preliminar.repesca.resultado.ganador
          : null,
      ].filter(Boolean));
      if (campeonato.ronda64.clasificados.some(id => !esperados.has(id))) {
        errores.push("La ronda de 64 contiene países que no se clasificaron.");
      }
    }

    return {
      ok: errores.length === 0,
      errores,
      conteos: {
        paises: idsEsperados.size,
        grupos: campeonato.grupos.length,
        batallasClasificacion,
        batallasClasificacionCompletadas: batallasCompletadas,
        directosClasificacion: directosClasificacion.length,
        terceros: terceros.length,
        preliminares: preliminares.length,
        preliminaresCompletados: preliminaresCompletados.length,
        ganadoresPreliminares: ganadoresPreliminares.filter(Boolean).length,
        directosPreliminar: campeonato.preliminar.directos.length,
        repescaCompletada: campeonato.preliminar.repesca.estado === "completada",
        ronda64: campeonato.ronda64.clasificados.length,
      },
    };
  }

  function letraGrupo(id) {
    const numero = Number(id);
    if (!Number.isInteger(numero) || numero < 1 || numero > 26) return String(id);
    return String.fromCharCode(64 + numero);
  }

  global.Campeonato = {
    CONFIG,
    FASES,
    letraGrupo,
    crear,
    asegurarBracket,
    actualizarBracket,
    propagarPartidoBracket,
    obtenerSiguienteBatalla,
    aplicarRivalidades,
    registrarResultado,
    reabrirResultado,
    construirPreliminar,
    construirRepesca,
    construirRonda64,
    avanzarFase,
    obtenerClasificadosDirectosClasificacion,
    obtenerTerceros,
    resumen,
    validar,
    crearAleatorio,
    barajar,
  };
})(typeof window !== "undefined" ? window : globalThis);
