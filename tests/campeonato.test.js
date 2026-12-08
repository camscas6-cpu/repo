"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const BattleSimulation = require("../js/simulation.js");

function crearContexto() {
  const context = vm.createContext({ window: {}, console });
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "..", "data", "paises.js"), "utf8"),
    context,
    { filename: "paises.js" }
  );
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "..", "js", "campeonato.js"), "utf8"),
    context,
    { filename: "campeonato.js" }
  );
  // campeonato.js se publica en window cuando existe (contexto de navegador).
  context.Campeonato = context.window.Campeonato;
  return context;
}

function cargarStorage(almacenInicial = null, clave = "espanaenguerra_v6") {
  let valor = almacenInicial;
  const localStorage = {
    getItem(nombre) {
      return nombre === clave ? valor : null;
    },
    setItem(nombre, contenido) {
      if (nombre === clave) valor = contenido;
    },
    removeItem(nombre) {
      if (nombre === clave) valor = null;
    },
  };
  const context = vm.createContext({ window: {}, console, localStorage });
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "..", "js", "storage.js"), "utf8"),
    context,
    { filename: "storage.js" }
  );
  return { context, localStorage };
}

function jugarCampeonato(context, campeonato, semillaBase = 1000, limite = 200) {
  const Campeonato = context.Campeonato;
  let combates = 0;

  while (combates < limite) {
    const descriptor = Campeonato.obtenerSiguienteBatalla(campeonato);
    if (!descriptor) break;

    const ids = descriptor.participantes.map(String);
    const semilla = semillaBase + combates;
    const simulacion = BattleSimulation.create(semilla, {
      bodyCount: Math.max(2, Math.min(8, ids.length)),
    });
    const resultado = simulacion.runToEnd();

    if (descriptor.tipo === "clasificacion") {
      Campeonato.registrarResultado(campeonato, descriptor, {
        clasificacion: resultado.classification.map(indice => String(ids[indice])),
        eliminaciones: resultado.eliminationOrder.map(indice => String(ids[indice])),
        duracion: resultado.duration,
        semilla,
        motivoFinal: resultado.reason,
      });
    } else {
      const indiceGanador = Number.isInteger(resultado.winnerIndex)
        ? resultado.winnerIndex
        : resultado.winner === "A" ? 0 : 1;
      Campeonato.registrarResultado(campeonato, descriptor, {
        ganador: String(ids[indiceGanador]),
        perdedor: String(ids[indiceGanador === 0 ? 1 : 0]),
        duracion: resultado.duration,
        semilla,
        motivoFinal: resultado.reason,
      });
    }
    combates += 1;
  }

  return combates;
}

test("crear reparte 194 países en 12 grupos de 15 y uno de 14", () => {
  const context = crearContexto();
  const paises = context.window.PAISES_MUESTRA;
  const campeonato = context.Campeonato.crear(paises, { semilla: 424242 });

  assert.equal(campeonato.grupos.length, 13);
  assert.equal(campeonato.totalPaises, 194);
  assert.equal(paises.some(pais => pais.id === "il"), false);
  const ids = [];
  for (const grupo of campeonato.grupos) {
    const tamano = grupo.participantes.length;
    assert.ok(tamano === 14 || tamano === 15);
    assert.equal(new Set(grupo.participantes).size, tamano);
    assert.equal(grupo.batallas.length, 2);
    assert.equal(grupo.batallas[0].participantes.length, Math.ceil(tamano / 2));
    assert.equal(grupo.batallas[1].participantes.length, Math.floor(tamano / 2));
    const participantesEnBatallas = grupo.batallas.flatMap(batalla => batalla.participantes);
    assert.deepEqual(
      [...new Set(participantesEnBatallas)].sort(),
      [...grupo.participantes].sort()
    );
    ids.push(...grupo.participantes);
  }
  assert.equal(campeonato.grupos.filter(grupo => grupo.participantes.length === 15).length, 12);
  assert.equal(campeonato.grupos.filter(grupo => grupo.participantes.length === 14).length, 1);
  assert.equal(ids.length, 194);
  assert.equal(new Set(ids).size, 194);
  assert.equal(campeonato.fase, context.Campeonato.FASES.CLASIFICACION);
  assert.ok(campeonato.grupos.every(grupo =>
    grupo.batallas.every(batalla => !batalla.resultado && batalla.estado === "pendiente")
  ));
});

test("crear es determinista y acepta catálogos de distinto tamaño", () => {
  const context = crearContexto();
  const paises = context.window.PAISES_MUESTRA;
  const a = context.Campeonato.crear(paises, { semilla: 777 });
  const b = context.Campeonato.crear(paises, { semilla: 777 });

  assert.deepEqual(
    a.grupos.map(grupo => grupo.participantes),
    b.grupos.map(grupo => grupo.participantes)
  );
  const menor = context.Campeonato.crear(paises.slice(0, 193), { semilla: 777 });
  assert.equal(menor.totalPaises, 193);
  assert.equal(context.Campeonato.validar(menor, paises.slice(0, 193)).ok, true);
  assert.throws(() => context.Campeonato.crear(paises.slice(0, 1)), /al menos 2 países/);
});

test("un campeonato completo produce 52 + 26 → 13 → 11 + 1 = 64 únicos", () => {
  const context = crearContexto();
  const Campeonato = context.Campeonato;
  const paises = context.window.PAISES_MUESTRA;
  const campeonato = Campeonato.crear(paises, { semilla: 2026 });

  const combates = jugarCampeonato(context, campeonato, 1000, 40);
  assert.equal(combates, 40);
  assert.equal(campeonato.fase, Campeonato.FASES.RONDA_64);

  const validacion = Campeonato.validar(campeonato, paises);
  assert.equal(validacion.ok, true, validacion.errores.join(" | "));
  assert.deepEqual({ ...validacion.conteos }, {
    paises: 194,
    grupos: 13,
    batallasClasificacion: 26,
    batallasClasificacionCompletadas: 26,
    directosClasificacion: 52,
    terceros: 26,
    preliminares: 13,
    preliminaresCompletados: 13,
    ganadoresPreliminares: 13,
    directosPreliminar: 11,
    repescaCompletada: true,
    ronda64: 64,
  });

  const directos = campeonato.grupos.flatMap(grupo =>
    grupo.batallas.flatMap(batalla => [batalla.resultado.ganador, batalla.resultado.segundo])
  );
  const terceros = campeonato.grupos.flatMap(grupo =>
    grupo.batallas.map(batalla => batalla.resultado.tercero)
  );
  const ganadoresPreliminares = campeonato.preliminar.enfrentamientos.map(
    enfrentamiento => enfrentamiento.resultado.ganador
  );

  assert.equal(directos.length, 52);
  assert.equal(new Set(directos).size, 52);
  assert.equal(terceros.length, 26);
  assert.equal(new Set(terceros).size, 26);
  assert.equal(ganadoresPreliminares.length, 13);
  assert.equal(new Set(ganadoresPreliminares).size, 13);

  const clasificados = campeonato.ronda64.clasificados;
  assert.equal(clasificados.length, 64);
  assert.equal(new Set(clasificados).size, 64);
  assert.equal(campeonato.ronda64.directosClasificacion.length, 52);
  assert.equal(campeonato.ronda64.directosPreliminar.length, 11);
  assert.equal(typeof campeonato.ronda64.repescaGanador, "string");

  const directosClasificacion = new Set(directos);
  const directosPreliminar = new Set(campeonato.preliminar.directos);
  const ganadorRepesca = campeonato.ronda64.repescaGanador;
  const repesca = campeonato.preliminar.repesca;
  const perdedorRepesca = repesca.resultado.perdedor;

  for (const id of clasificados) {
    const apariciones =
      (directosClasificacion.has(id) ? 1 : 0) +
      (directosPreliminar.has(id) ? 1 : 0) +
      (id === ganadorRepesca ? 1 : 0);
    assert.equal(apariciones, 1, `${id} debe clasificarse exactamente por una vía`);
  }
  assert.ok(!clasificados.includes(perdedorRepesca));

  // Ningún eliminado de la clasificación reaparece en la preliminar.
  const eliminadosClasificacion = new Set(
    campeonato.grupos.flatMap(grupo =>
      grupo.batallas.flatMap(batalla => batalla.resultado.eliminaciones)
    )
  );
  for (const enfrentamiento of campeonato.preliminar.enfrentamientos) {
    assert.ok(eliminadosClasificacion.has(enfrentamiento.paisA));
    assert.ok(eliminadosClasificacion.has(enfrentamiento.paisB));
  }
});

test("el bracket se crea, se llena y propaga resultados hasta definir campeón", () => {
  const context = crearContexto();
  const Campeonato = context.Campeonato;
  const campeonato = Campeonato.crear(context.window.PAISES_MUESTRA, { semilla: 2027 });

  assert.ok(campeonato.bracket);
  assert.equal(jugarCampeonato(context, campeonato, 3000, 40), 40);
  assert.equal(campeonato.fase, Campeonato.FASES.RONDA_64);

  const bracket = campeonato.bracket;
  const ronda64 = bracket.rondas.find(ronda => ronda.id === "r64");
  assert.equal(ronda64.partidos.length, 32);
  assert.ok(ronda64.partidos.every(partido => partido.a && partido.b));
  assert.equal(bracket.clasificados.length, 64);

  const descriptor = Campeonato.obtenerSiguienteBatalla(campeonato);
  assert.equal(descriptor.tipo, "bracket");
  assert.equal(descriptor.ronda, "r64");
  const [ganador, perdedor] = descriptor.participantes;
  Campeonato.registrarResultado(campeonato, descriptor, {
    ganador,
    perdedor,
    duracion: 10,
    semilla: 4000,
  });

  const primerPartido = ronda64.partidos[0];
  const destino = primerPartido.destinoGanador;
  const siguienteRonda = bracket.rondas.find(ronda => ronda.id === "r32");
  const partidoDestino = siguienteRonda.partidos.find(
    partido => partido.id === destino.partidoId
  );
  assert.equal(partidoDestino[destino.lado === 0 ? "a" : "b"], ganador);

  assert.equal(jugarCampeonato(context, campeonato, 5000), 63);
  assert.equal(campeonato.fase, Campeonato.FASES.FINALIZADO);
  assert.equal(bracket.estado, "completado");
  assert.ok(bracket.campeon);
  const semifinales = bracket.rondas.find(ronda => ronda.id === "sf").partidos;
  const tercerPuesto = bracket.rondas.find(ronda => ronda.id === "third").partidos[0];
  const final = bracket.rondas.find(ronda => ronda.id === "final").partidos[0];
  assert.equal(tercerPuesto.a, semifinales[0].resultado.perdedor);
  assert.equal(tercerPuesto.b, semifinales[1].resultado.perdedor);
  assert.equal(bracket.campeon, final.resultado.ganador);
  assert.equal(bracket.tercero, tercerPuesto.resultado.ganador);
  assert.equal(Campeonato.obtenerSiguienteBatalla(campeonato), null);
  assert.ok(bracket.rondas.every(ronda =>
    ronda.partidos.every(partido => partido.estado === "completada")
  ));
});

test("las rivalidades ajustan partidos pendientes y la repetición sustituye el resultado", () => {
  const context = crearContexto();
  const Campeonato = context.Campeonato;
  const campeonato = Campeonato.crear(context.window.PAISES_MUESTRA, { semilla: 2028 });
  assert.equal(jugarCampeonato(context, campeonato, 6000, 40), 40);

  const bracket = campeonato.bracket;
  const ronda64 = bracket.rondas.find(ronda => ronda.id === "r64");
  const descriptor = Campeonato.obtenerSiguienteBatalla(campeonato);
  const [ganadorOriginal, perdedor] = descriptor.participantes;
  Campeonato.registrarResultado(campeonato, descriptor, {
    ganador: ganadorOriginal,
    perdedor,
    duracion: 10,
    semilla: 7000,
  });

  const destino = descriptor.id;
  const partido = ronda64.partidos.find(item => item.id === destino);
  const partidoDestino = bracket.rondas
    .find(ronda => ronda.id === "r32")
    .partidos.find(item => item.id === partido.destinoGanador.partidoId);
  const ladoDestino = partido.destinoGanador.lado === 0 ? "a" : "b";
  assert.equal(partidoDestino[ladoDestino], ganadorOriginal);

  Campeonato.reabrirResultado(campeonato, descriptor);
  assert.equal(partido.estado, "pendiente");
  assert.equal(partidoDestino[ladoDestino], null);
  assert.equal(Campeonato.obtenerSiguienteBatalla(campeonato).id, descriptor.id);

  Campeonato.registrarResultado(campeonato, descriptor, {
    ganador: perdedor,
    perdedor: ganadorOriginal,
    duracion: 11,
    semilla: 7001,
  });
  assert.equal(partidoDestino[ladoDestino], perdedor);

  const pareja = [ronda64.partidos[1].a, ronda64.partidos[2].a];
  assert.equal(Campeonato.aplicarRivalidades(campeonato, [pareja]), 1);
  assert.ok(ronda64.partidos.some(item =>
    [item.a, item.b].includes(pareja[0]) && [item.a, item.b].includes(pareja[1])
  ));
  const participantes = ronda64.partidos.flatMap(item => [item.a, item.b]);
  assert.equal(new Set(participantes).size, participantes.length);
});

test("el ranking preliminar ordena por tiempo y manda los 2 más lentos a la repesca", () => {
  const context = crearContexto();
  const Campeonato = context.Campeonato;
  const paises = context.window.PAISES_MUESTRA;
  const campeonato = Campeonato.crear(paises, { semilla: 9090 });

  jugarCampeonato(context, campeonato);

  const ranking = campeonato.preliminar.ranking;
  assert.equal(ranking.length, 13);
  for (let indice = 1; indice < ranking.length; indice += 1) {
    assert.ok(
      ranking[indice - 1].tiempo <= ranking[indice].tiempo,
      "el ranking debe ser ascendente por tiempo"
    );
  }

  assert.deepEqual(
    campeonato.preliminar.directos,
    ranking.slice(0, 11).map(item => item.id)
  );
  assert.equal(campeonato.preliminar.repesca.paisA, ranking[11].id);
  assert.equal(campeonato.preliminar.repesca.paisB, ranking[12].id);
  assert.ok([ranking[11].id, ranking[12].id].includes(campeonato.ronda64.repescaGanador));
});

test("registrar un resultado en una batalla ya completada falla", () => {
  const context = crearContexto();
  const Campeonato = context.Campeonato;
  const paises = context.window.PAISES_MUESTRA;
  const campeonato = Campeonato.crear(paises, { semilla: 31 });
  const descriptor = Campeonato.obtenerSiguienteBatalla(campeonato);
  const ids = descriptor.participantes.map(String);

  Campeonato.registrarResultado(campeonato, descriptor, {
    clasificacion: ids.slice().reverse(),
    eliminaciones: ids.slice(1, ids.length - 1),
    duracion: 12,
    semilla: 1,
    motivoFinal: "elimination",
  });

  assert.throws(
    () => Campeonato.registrarResultado(campeonato, descriptor, {
      clasificacion: ids,
      eliminaciones: ids.slice(1),
      duracion: 12,
      semilla: 1,
    }),
    /ya está completada/
  );
});

test("storage v6 guarda, carga y descarta partidas de versiones anteriores", () => {
  const context = crearContexto();
  const Campeonato = context.Campeonato;
  const paises = context.window.PAISES_MUESTRA;
  const campeonato = Campeonato.crear(paises, { semilla: 55 });

  // estadoInicial se define en storage.js, así que se carga allí.
  const storage = cargarStorage();
  const estadoValido = storage.context.window.estadoInicial(campeonato);
  assert.equal(storage.context.window.Storage.guardar(estadoValido), true);
  const recuperado = storage.context.window.Storage.cargar();
  assert.equal(recuperado.version, 6);
  assert.equal(recuperado.campeonato.grupos.length, 13);
  assert.equal(recuperado.partidosTotales, 0);
  assert.equal(recuperado.configuracion.emparejamientosRivales, false);

  const partidaAnterior = JSON.parse(JSON.stringify(estadoValido));
  delete partidaAnterior.configuracion.emparejamientosRivales;
  storage.localStorage.setItem("espanaenguerra_v6", JSON.stringify(partidaAnterior));
  assert.equal(
    storage.context.window.Storage.cargar().configuracion.emparejamientosRivales,
    false
  );

  const v4 = storage.context.window.Storage;
  assert.equal(storage.localStorage.getItem("espanaenguerra_v6") != null, true);
  storage.localStorage.setItem(
    "espanaenguerra_v6",
    JSON.stringify({ version: 5, municipios: [] })
  );
  assert.equal(v4.cargar(), null);
});

test("storage v6 rechaza una estructura de campeonato inválida", () => {
  const context = crearContexto();
  const Campeonato = context.Campeonato;
  const paises = context.window.PAISES_MUESTRA;
  const campeonato = Campeonato.crear(paises, { semilla: 12 });
  campeonato.grupos.pop();

  const storage = cargarStorage();
  assert.throws(
    () => storage.context.window.estadoInicial(campeonato),
    /13 grupos/
  );

  const incompleto = Campeonato.crear(paises, { semilla: 12 });
  incompleto.grupos[0].participantes[0] = incompleto.grupos[1].participantes[0];
  assert.throws(
    () => storage.context.window.estadoInicial(incompleto),
    /duplicado/i
  );
});
