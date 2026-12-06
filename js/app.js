// ============================================================
// ESPAÑA EN GUERRA — Aplicación principal
// ============================================================

(function () {
  "use strict";

  const BATALLAS_POR_EPISODIO = 3;

  // Estado de la competición
  let estado = null;
  let municipiosBase = []; // municipios con datos base (población, superficie)
  let rangos = null; // rangos para normalización logarítmica
  let batallaActual = null; // batalla en pantalla (con datos de poder generados)

  // ----------------------------------------------------------
  // Inicialización
  // ----------------------------------------------------------
  function iniciar() {
    // Intentar cargar estado persistido
    const guardado = Storage.cargar();

    if (guardado) {
      estado = guardado;
      const datosActualizados = sincronizarDatosMuestra(estado, true);
      const progresoGuardado = Number(estado.batallaEnEpisodio);
      estado.batallaEnEpisodio = Number.isInteger(progresoGuardado) &&
        progresoGuardado >= 0 && progresoGuardado <= BATALLAS_POR_EPISODIO
        ? progresoGuardado
        : 1;
      if (typeof estado.pantallaBatallaLimpiada !== "boolean") {
        estado.pantallaBatallaLimpiada = false;
      }
      rangos = calcularRangosDesdeMunicipios(estado.municipios);
      estado.rangos = rangos;
      // Reconstruir lista base a partir de los municipios guardados
      municipiosBase = estado.municipios.map(m => ({
        id: m.id,
        name: m.nombre,
        province: m.provincia,
        autonomousCommunity: m.comunidad,
        population: Number(m.poblacion) || 0,
        surface: Number(m.superficie) || 0,
        populationYear: m.populationYear,
        populationSource: m.populationSource,
        surfaceSource: m.surfaceSource,
        image: m.image,
        imageCredit: m.imageCredit,
        imageLicense: m.imageLicense,
        imageSource: m.imageSource,
        provisional: m.provisional,
      }));
      if (datosActualizados) Storage.guardar(estado);
    } else {
      // Primera ejecución: usar muestra y calcular rangos
      municipiosBase = window.MUNICIPIOS_MUESTRA;
      rangos = window.calcularRangos(municipiosBase);
      estado = window.estadoInicial(municipiosBase, rangos);
      Storage.guardar(estado);
    }

    // Configurar UI de filtros territoriales
    UI.renderFiltrosTerritoriales(municipiosBase);
    actualizarResumenMunicipios();

    // Configurar listeners
    configurarListeners();
    actualizarControlSonidos(window.Sonidos.activados());

    // Arrancar en pantalla de batalla
    UI.mostrarSeccion("batalla");

    // Mostrar el último resultado guardado; la primera batalla se inicia manualmente.
    if (estado.ultimaBatalla && !estado.pantallaBatallaLimpiada) {
      renderPantallaBatalla(estado.ultimaBatalla, false);
      batallaActual = estado.ultimaBatalla;
    } else {
      UI.limpiarPantallaBatalla();
      if (!estado.pantallaBatallaLimpiada) {
        UI.renderCabeceraBatalla(
          estado.episodio,
          estado.batallaEnEpisodio || 1,
          BATALLAS_POR_EPISODIO
        );
      }
    }
  }

  function calcularRangosDesdeMunicipios(municipios) {
    return window.calcularRangos(municipios.map(m => ({
      population: m.poblacion,
      surface: m.superficie,
    })));
  }

  function actualizarResumenMunicipios() {
    const resumen = document.getElementById("resumen-municipios");
    if (!resumen) return;
    const pequenos = municipiosBase.filter(m => Number(m.population) < 20000).length;
    resumen.textContent = `${municipiosBase.length} municipios; ${pequenos} con menos de 20.000 habitantes.`;
  }

  function claveMunicipio(nombre) {
    return String(nombre || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("es")
      .trim();
  }

  function sincronizarDatosMuestra(estadoGuardado, agregarFaltantes = false) {
    const muestraPorNombre = new Map(
      window.MUNICIPIOS_MUESTRA.map(m => [claveMunicipio(m.name), m])
    );
    let cambiado = false;

    const copiarDatosOficiales = (registro, municipio) => {
      const datos = {
        id: municipio.id,
        nombre: municipio.name,
        provincia: municipio.province,
        comunidad: municipio.autonomousCommunity,
        poblacion: municipio.population,
        superficie: municipio.surface,
        populationYear: municipio.populationYear,
        populationSource: municipio.populationSource,
        surfaceSource: municipio.surfaceSource,
        image: municipio.image,
        imageCredit: municipio.imageCredit,
        imageLicense: municipio.imageLicense,
        imageSource: municipio.imageSource,
        provisional: false,
      };

      Object.keys(datos).forEach(clave => {
        if (registro[clave] !== datos[clave]) {
          registro[clave] = datos[clave];
          cambiado = true;
        }
      });
    };

    const registrosGuardados = estadoGuardado.municipios || [];
    window.MUNICIPIOS_MUESTRA.forEach(municipio => {
      const clave = claveMunicipio(municipio.name);
      const registro = registrosGuardados.find(
        guardado => claveMunicipio(guardado.nombre) === clave
      );
      if (registro) {
        copiarDatosOficiales(registro, municipio);
      } else if (agregarFaltantes) {
        registrosGuardados.push({
          id: municipio.id,
          nombre: municipio.name,
          provincia: municipio.province,
          comunidad: municipio.autonomousCommunity,
          poblacion: municipio.population,
          superficie: municipio.surface,
          populationYear: municipio.populationYear,
          populationSource: municipio.populationSource,
          surfaceSource: municipio.surfaceSource,
          image: municipio.image,
          imageCredit: municipio.imageCredit,
          imageLicense: municipio.imageLicense,
          imageSource: municipio.imageSource,
          provisional: false,
          partidosJugados: 0,
          victorias: 0,
          empates: 0,
          derrotas: 0,
          puntos: 0,
        });
        cambiado = true;
      }
    });
    estadoGuardado.municipios = registrosGuardados;

    const actualizarBatalla = batalla => {
      if (!batalla) return;
      ["municipioA", "municipioB"].forEach(lado => {
        const registro = batalla[lado];
        if (!registro) return;
        const municipio = muestraPorNombre.get(claveMunicipio(registro.nombre));
        if (municipio) copiarDatosOficiales(registro, municipio);
      });
    };

    (estadoGuardado.historial || []).forEach(actualizarBatalla);
    actualizarBatalla(estadoGuardado.ultimaBatalla);
    return cambiado;
  }

  function actualizarControlBatalla(enCurso) {
    const boton = document.getElementById("btn-iniciar");
    if (!boton) return;

    boton.disabled = enCurso;
    boton.setAttribute("aria-busy", String(enCurso));
    boton.setAttribute("aria-label", enCurso ? "Sorteando batalla" : "Iniciar nueva batalla");
  }

  function anunciarEstadoBatalla(texto) {
    const elemento = document.getElementById("resultado-batalla-a11y");
    if (!elemento) return;

    elemento.textContent = texto;
  }

  // ----------------------------------------------------------
  // Generación de batalla
  // ----------------------------------------------------------
  function generarBatalla(tipo) {
    let munA, munB;
    const numeroBatallaEpisodio = estado.batallaEnEpisodio || 1;

    switch (tipo) {
      case "aleatoria": {
        const par = window.seleccionarAleatorios(
          municipiosBase,
          estado.ultimaBatalla,
          estado.configuracion.evitarRepetidosConsecutivos
        );
        if (par) {
          munA = par[0];
          munB = par[1];
        }
        break;
      }
      case "comunidad": {
        const comunidades = [...new Set(municipiosBase.map(m => m.autonomousCommunity))];
        const comunidad = comunidades[Math.floor(Math.random() * comunidades.length)];
        const miembros = municipiosBase.filter(m => m.autonomousCommunity === comunidad);
        const candidatos = miembros.length < 2 ? municipiosBase : miembros;
        const par = window.seleccionarAleatorios(
          candidatos,
          estado.ultimaBatalla,
          estado.configuracion.evitarRepetidosConsecutivos
        );
        if (par) [munA, munB] = par;
        break;
      }
      case "provincia": {
        const provincias = [...new Set(municipiosBase.map(m => m.province))];
        const provincia = provincias[Math.floor(Math.random() * provincias.length)];
        const miembros = municipiosBase.filter(m => m.province === provincia);
        const candidatos = miembros.length < 2 ? municipiosBase : miembros;
        const par = window.seleccionarAleatorios(
          candidatos,
          estado.ultimaBatalla,
          estado.configuracion.evitarRepetidosConsecutivos
        );
        if (par) [munA, munB] = par;
        break;
      }
      case "especial": {
        const { pequenos, grandes } = window.separarPorTamano(municipiosBase, 50000);
        if (pequenos.length === 0 || grandes.length === 0) {
          const par = window.seleccionarAleatorios(
            municipiosBase,
            estado.ultimaBatalla,
            estado.configuracion.evitarRepetidosConsecutivos
          );
          if (par) [munA, munB] = par;
        } else {
          munA = pequenos[Math.floor(Math.random() * pequenos.length)];
          munB = grandes[Math.floor(Math.random() * grandes.length)];
          const anteriorA = estado.ultimaBatalla && estado.ultimaBatalla.municipioA &&
            estado.ultimaBatalla.municipioA.id;
          const anteriorB = estado.ultimaBatalla && estado.ultimaBatalla.municipioB &&
            estado.ultimaBatalla.municipioB.id;
          const mismaPareja =
            (munA.id === anteriorA && munB.id === anteriorB) ||
            (munA.id === anteriorB && munB.id === anteriorA);

          if (estado.configuracion.evitarRepetidosConsecutivos && mismaPareja) {
            const alternativasGrandes = grandes.filter(m => m.id !== munA.id && m.id !== munB.id);
            if (alternativasGrandes.length > 0) {
              munB = alternativasGrandes[Math.floor(Math.random() * alternativasGrandes.length)];
            } else {
              const alternativasPequenas = pequenos.filter(m => m.id !== munA.id && m.id !== munB.id);
              if (alternativasPequenas.length > 0) {
                munA = alternativasPequenas[Math.floor(Math.random() * alternativasPequenas.length)];
              }
            }
          }
        }
        break;
      }
      case "manual": {
        if (batallaActual && batallaActual.municipioA && batallaActual.municipioB) {
          munA = municipiosBase.find(m => m.id === batallaActual.municipioA.id);
          munB = municipiosBase.find(m => m.id === batallaActual.municipioB.id);
          if (!munA || !munB) {
            const par = window.seleccionarAleatorios(municipiosBase, estado.ultimaBatalla, true);
            munA = par[0]; munB = par[1];
          }
        } else {
          const par = window.seleccionarAleatorios(municipiosBase, estado.ultimaBatalla, true);
          munA = par[0]; munB = par[1];
        }
        break;
      }
      default: {
        const par = window.seleccionarAleatorios(
          municipiosBase,
          estado.ultimaBatalla,
          estado.configuracion.evitarRepetidosConsecutivos
        );
        if (!par) { munA = null; munB = null; }
        else { munA = par[0]; munB = par[1]; }
      }
    }

    if (!munA || !munB) {
      anunciarEstadoBatalla("No hay suficientes municipios para iniciar una batalla.");
      return false;
    }

    // Preparar datos de batalla: normalizaciones, suerte, bonificación, poder final
    const datos = window.prepararDatosBatalla(munA, munB, rangos);

    // Resolver batalla basada en diferencia de poder
    const resultado = window.resolverBatalla(datos.municipioA.poder, datos.municipioB.poder);

    // Construir objeto de batalla completo (con todos los valores para persistencia)
    const batalla = {
      id: "b_" + Date.now(),
      episodio: estado.episodio,
      numeroBatallaEpisodio: numeroBatallaEpisodio,
      tipo: tipo,
      fecha: new Date().toISOString(),
      semilla: Date.now(),
      municipioA: {
        id: munA.id,
        nombre: munA.name,
        provincia: munA.province,
        comunidad: munA.autonomousCommunity,
        poblacion: munA.population,
        superficie: munA.surface,
        populationYear: munA.populationYear,
        populationSource: munA.populationSource,
        surfaceSource: munA.surfaceSource,
        image: munA.image,
        imageCredit: munA.imageCredit,
        imageLicense: munA.imageLicense,
        imageSource: munA.imageSource,
        pobNorm: datos.municipioA.pobNorm,
        supNorm: datos.municipioA.supNorm,
        sue: datos.municipioA.sue,
        bon: datos.municipioA.bon,
        poder: datos.municipioA.poder,
        provisional: munA.provisional,
      },
      municipioB: {
        id: munB.id,
        nombre: munB.name,
        provincia: munB.province,
        comunidad: munB.autonomousCommunity,
        poblacion: munB.population,
        superficie: munB.surface,
        populationYear: munB.populationYear,
        populationSource: munB.populationSource,
        surfaceSource: munB.surfaceSource,
        image: munB.image,
        imageCredit: munB.imageCredit,
        imageLicense: munB.imageLicense,
        imageSource: munB.imageSource,
        pobNorm: datos.municipioB.pobNorm,
        supNorm: datos.municipioB.supNorm,
        sue: datos.municipioB.sue,
        bon: datos.municipioB.bon,
        poder: datos.municipioB.poder,
        provisional: munB.provisional,
      },
      ...resultado,
    };

    estado.pantallaBatallaLimpiada = false;

    // Actualizar clasificación (liga)
    window.actualizarClasificacion(estado, batalla);

    // Guardar en historial (con todos los valores para reproducibilidad)
    estado.historial.push(batalla);
    estado.ultimaBatalla = batalla;
    estado.partidosTotales += 1;

    if (numeroBatallaEpisodio === BATALLAS_POR_EPISODIO) {
      estado.episodio += 1;
      estado.batallaEnEpisodio = 1;
    } else {
      estado.batallaEnEpisodio = numeroBatallaEpisodio + 1;
    }

    // Persistir
    Storage.guardar(estado);

    // Guardar batalla actual para la UI
    batallaActual = batalla;

    // Renderizar pantalla de batalla (con animación slot)
    renderPantallaBatalla(batalla);

    // Sincronizar municipios base con datos de liga
    sincronizarMunicipiosBase();

    return true;
  }

  function sincronizarMunicipiosBase() {
    // No hay campo de poder estático en municipios (el poder se calcula por batalla)
    // Los datos de liga ya están en estado.municipios
  }

  function municipioParaBatallaUI(municipio) {
    return {
      name: municipio.nombre,
      province: municipio.provincia,
      autonomousCommunity: municipio.comunidad,
      population: municipio.poblacion,
      surface: municipio.superficie,
      populationYear: municipio.populationYear,
      sue: municipio.sue,
      bon: municipio.bon,
      poderFinal: municipio.poder,
      image: municipio.image,
      imageCredit: municipio.imageCredit,
      imageLicense: municipio.imageLicense,
      imageSource: municipio.imageSource,
      provisional: municipio.provisional,
    };
  }

  function estadoVisualBatalla(batalla, lado) {
    if (batalla.ganador !== "A" && batalla.ganador !== "B") return "empate";
    return batalla.ganador === lado ? "ganador" : "perdedor";
  }

  function anunciarResultadoBatalla(batalla) {
    if (batalla.ganador !== "A" && batalla.ganador !== "B") {
      anunciarEstadoBatalla("Empate entre " + batalla.municipioA.nombre + " y " + batalla.municipioB.nombre + ".");
    } else {
      const ganador = batalla.ganador === "A" ? batalla.municipioA : batalla.municipioB;
      anunciarEstadoBatalla("Gana " + ganador.nombre + ".");
    }
  }

  // ----------------------------------------------------------
  // Render de pantalla de batalla con animación tipo slot/ruleta
  // ----------------------------------------------------------
  function renderPantallaBatalla(batalla, animar = true) {
    if (animar) {
      UI.renderCabeceraBatalla(
        batalla.episodio,
        batalla.numeroBatallaEpisodio || estado.batallaEnEpisodio,
        BATALLAS_POR_EPISODIO
      );
    } else {
      if (!estado.pantallaBatallaLimpiada) {
        UI.renderCabeceraBatalla(estado.episodio, estado.batallaEnEpisodio, BATALLAS_POR_EPISODIO);
      }
    }

    if (!animar) {
      UI.renderMunicipioCard("A", municipioParaBatallaUI(batalla.municipioA), estadoVisualBatalla(batalla, "A"));
      UI.renderMunicipioCard("B", municipioParaBatallaUI(batalla.municipioB), estadoVisualBatalla(batalla, "B"));
      actualizarControlBatalla(false);
      return;
    }

    actualizarControlBatalla(true);

     // Limpiar nombres y ubicaciones antes de la animación
    const nombreA = document.getElementById("nombre-a");
    const ubicacionA = document.getElementById("ubicacion-a");
    const poderA = document.getElementById("poder-a");
    const statsA = document.getElementById("estadisticas-a");
    const nombreB = document.getElementById("nombre-b");
    const ubicacionB = document.getElementById("ubicacion-b");
    const poderB = document.getElementById("poder-b");
    const statsB = document.getElementById("estadisticas-b");
    const imagenA = document.getElementById("imagen-a");
    const imagenB = document.getElementById("imagen-b");
    const estadoA = document.getElementById("estado-a");
    const estadoB = document.getElementById("estado-b");

    nombreA.textContent = "";
    ubicacionA.textContent = "-";
    poderA.textContent = "?";
    statsA.innerHTML = "";
    nombreB.textContent = "";
    ubicacionB.textContent = "-";
    poderB.textContent = "?";
    statsB.innerHTML = "";

    imagenA.className = "municipio-imagen";
    imagenA.innerHTML = '<div class="placeholder-img">?</div>';
    imagenB.className = "municipio-imagen";
    imagenB.innerHTML = '<div class="placeholder-img">?</div>';

    estadoA.textContent = "";
    estadoA.className = "estado";
    estadoA.style.color = "";
    estadoA.style.textShadow = "";
    estadoB.textContent = "";
    estadoB.className = "estado";
    estadoB.style.color = "";
    estadoB.style.textShadow = "";
 
     // Reset estados visuales
    document.getElementById("card-a").classList.remove("winner", "loser");
    document.getElementById("card-b").classList.remove("winner", "loser");
    document.getElementById("card-a").style.borderColor = "";
    document.getElementById("card-a").style.boxShadow = "";
    document.getElementById("card-b").style.borderColor = "";
    document.getElementById("card-b").style.boxShadow = "";

    // Ambos paneles comparten un solo ritmo de ruleta para evitar sonidos duplicados.
    const sincronizarSonido = (accion, etapa, intervalo) => {
      if (accion === "paso") {
        window.Sonidos.pasoRuleta(etapa, intervalo);
      } else {
        window.Sonidos.fijarRuleta(etapa);
      }
    };

    // Animación slot: ambos empiezan al mismo tiempo, B termina 1.5s después
    UI.animarSlotMunicipio(
      nombreA, ubicacionA, poderA, statsA, imagenA,
      municipioParaBatallaUI(batalla.municipioA),
      municipiosBase,
      () => {
        // A terminó primero: aplicar clase de ganador/perdedor a A
        UI.renderMunicipioCard("A", municipioParaBatallaUI(batalla.municipioA), estadoVisualBatalla(batalla, "A"));
      },
      0,
      sincronizarSonido
    );

    UI.animarSlotMunicipio(
      nombreB, ubicacionB, poderB, statsB, imagenB,
      municipioParaBatallaUI(batalla.municipioB),
      municipiosBase,
      () => {
        // Al terminar la fuerza de B, aplicar su estado visual.
        UI.renderMunicipioCard("B", municipioParaBatallaUI(batalla.municipioB), estadoVisualBatalla(batalla, "B"));

        anunciarResultadoBatalla(batalla);
          window.Sonidos.finalizarSorteo(batalla.ganador);
        UI.renderCabeceraBatalla(estado.episodio, estado.batallaEnEpisodio, BATALLAS_POR_EPISODIO);
        actualizarControlBatalla(false);
      }
    );
  }

  // ----------------------------------------------------------
  // Pantalla de clasificación
  // ----------------------------------------------------------
  function renderClasificacion() {
    const header = document.querySelector("#sec-clasificacion .seccion-header");
    const scope = document.querySelector("#sec-clasificacion .filtro.active").dataset.scope;

    // Eliminar selects previos de filtro territorial
    const prev = document.getElementById("filtros-territoriales-clasif");
    if (prev) prev.remove();

    let lista = window.obtenerClasificacion(municipiosBase);
    let filtroCampo = null;
    let filtroValor = "todos";

    if (scope === "comunidad" || scope === "provincia") {
      const campo = scope === "comunidad" ? "comunidad" : "provincia";
      filtroCampo = campo;

      const valores = [...new Set(municipiosBase.map(m => m[campo]))].sort();
      const select = document.createElement("select");
      select.id = "filtro-territorial-clasif";
      select.style = "margin-left:12px;padding:6px 10px;border-radius:6px;background:var(--panel);border:1px solid var(--border);color:var(--text);font-size:0.85rem;";
      select.innerHTML = '<option value="todos">Todos</option>' +
        valores.map(v => '<option value="' + v + '">' + v + '</option>').join("");

      const contenedor = document.createElement("div");
      contenedor.id = "filtros-territoriales-clasif";
      contenedor.style = "display:inline-flex;align-items:center;gap:8px;";
      contenedor.appendChild(select);
      header.appendChild(contenedor);

      select.addEventListener("change", () => {
        filtroValor = select.value;
        renderClasificacion();
      });
    }

    if (filtroCampo && filtroValor && filtroValor !== "todos") {
      lista = window.filtrarClasificacion(lista, filtroCampo, filtroValor);
    }

    UI.renderClasificacion(lista, "clasificacion-contenido", "Clasificación");
  }

  // ----------------------------------------------------------
  // Pantalla de municipios (listado + búsqueda)
  // ----------------------------------------------------------
  function renderMunicipios() {
    const nombre = document.getElementById("buscador-municipios").value;
    const comunidad = document.getElementById("filtro-comunidad").value;
    const provincia = document.getElementById("filtro-provincia").value;

    // Enriquecer municipiosBase con datos de liga (partidos, puntos, etc.)
    const conLiga = municipiosBase.map(m => {
      const estadoM = estado.municipios.find(em => em.id === m.id) || {};
      return {
        nombre: m.name,
        provincia: m.province,
        comunidad: m.autonomousCommunity,
        poblacion: m.population,
        superficie: m.surface,
        provisional: m.provisional,
        partidosJugados: estadoM.partidosJugados || 0,
        victorias: estadoM.victorias || 0,
        empates: estadoM.empates || 0,
        derrotas: estadoM.derrotas || 0,
        puntos: estadoM.puntos || 0,
      };
    });

    UI.renderListaMunicipios(
      conLiga,
      "municipios-contenido",
      nombre,
      comunidad,
      provincia
    );
  }

  // ----------------------------------------------------------
  // Pantalla de historial
  // ----------------------------------------------------------
  function renderHistorial() {
    UI.renderHistorial(estado.historial, "historial-contenido");
  }

  // ----------------------------------------------------------
  // Pantalla de estadísticas
  // ----------------------------------------------------------
  function renderEstadisticas() {
    const stats = window.estadisticasGlobales(estado);
    UI.renderEstadisticas(stats, "estadisticas-contenido");
  }

  // ----------------------------------------------------------
  // Configuración
  // ----------------------------------------------------------
  function renderConfiguracion() {
    const inputEpisodio = document.getElementById("input-episodio");
    if (inputEpisodio) inputEpisodio.value = estado.episodio;
    actualizarControlModoGrabacion(document.body.classList.contains("modo-grabacion"));
    actualizarControlSonidos(window.Sonidos.activados());
  }

  function actualizarControlSonidos(activados) {
    const boton = document.getElementById("btn-sonidos");
    if (!boton) return;

    boton.setAttribute("aria-pressed", String(activados));
    boton.textContent = activados ? "Desactivar efectos de sonido" : "Activar efectos de sonido";
  }

  function actualizarControlModoGrabacion(activado) {
    const boton = document.getElementById("btn-modo-grabacion");
    if (!boton) return;

    boton.setAttribute("aria-pressed", String(activado));
    boton.textContent = activado
      ? "Salir del modo de grabación 9:16"
      : "Activar modo de grabación 9:16";
  }

  // ----------------------------------------------------------
  // Listeners
  // ----------------------------------------------------------
  function configurarListeners() {
    document.addEventListener("click", (evento) => {
      const boton = evento.target.closest("button");
      if (!boton || boton.disabled || boton.id === "btn-iniciar") return;
      window.Sonidos.reproducir(boton.classList.contains("nav-btn") ? "navegacion" : "boton");
    }, true);

    // Navegación
    document.querySelectorAll(".nav-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const seccion = btn.dataset.section;
        UI.mostrarSeccion(seccion);

        // Renderizar según sección
        if (seccion === "clasificacion") renderClasificacion();
        if (seccion === "municipios") renderMunicipios();
        if (seccion === "historial") renderHistorial();
        if (seccion === "estadisticas") renderEstadisticas();
        if (seccion === "configuracion") renderConfiguracion();
      });
    });

    const btnModoGrabacion = document.getElementById("btn-modo-grabacion");
    if (btnModoGrabacion) {
      btnModoGrabacion.addEventListener("click", () => {
        const activado = !document.body.classList.contains("modo-grabacion");
        document.body.classList.toggle("modo-grabacion", activado);
        actualizarControlModoGrabacion(activado);
        UI.mostrarSeccion("batalla");
      });
    }

    const btnSonidos = document.getElementById("btn-sonidos");
    if (btnSonidos) {
      btnSonidos.addEventListener("click", () => {
        actualizarControlSonidos(window.Sonidos.alternar());
      });
    }

    const btnGuardarEpisodio = document.getElementById("btn-guardar-episodio");
    if (btnGuardarEpisodio) {
      btnGuardarEpisodio.addEventListener("click", () => {
        const inputEpisodio = document.getElementById("input-episodio");
        const episodio = inputEpisodio ? Number(inputEpisodio.value) : NaN;
        if (!Number.isSafeInteger(episodio) || episodio < 1) {
          UI.mostrarEstado("El episodio debe ser un número entero mayor que cero.", "error");
          return;
        }

        const episodioAnterior = estado.episodio;
        estado.episodio = episodio;
        if (!Storage.guardar(estado)) {
          estado.episodio = episodioAnterior;
          if (inputEpisodio) inputEpisodio.value = episodioAnterior;
          UI.mostrarEstado("No se pudo guardar el episodio.", "error");
          return;
        }

        if (!estado.pantallaBatallaLimpiada) {
          UI.renderCabeceraBatalla(estado.episodio, estado.batallaEnEpisodio, BATALLAS_POR_EPISODIO);
        }
        UI.mostrarEstado(
          `Episodio ${episodio} guardado para la próxima batalla. Se conserva el progreso ${estado.batallaEnEpisodio}/${BATALLAS_POR_EPISODIO}.`,
          "ok"
        );
      });
    }

    const btnLimpiarPantallaBatalla = document.getElementById("btn-limpiar-pantalla-batalla");
    if (btnLimpiarPantallaBatalla) {
      btnLimpiarPantallaBatalla.addEventListener("click", () => {
        const botonBatalla = document.getElementById("btn-iniciar");
        if (botonBatalla && botonBatalla.disabled) {
          UI.mostrarEstado("Espera a que termine la batalla antes de limpiar la pantalla.", "error");
          return;
        }

        const pantallaYaLimpiada = estado.pantallaBatallaLimpiada;
        const progresoAnterior = estado.batallaEnEpisodio;
        estado.pantallaBatallaLimpiada = true;
        estado.batallaEnEpisodio = 0;
        if (!Storage.guardar(estado)) {
          estado.pantallaBatallaLimpiada = pantallaYaLimpiada;
          estado.batallaEnEpisodio = progresoAnterior;
          UI.mostrarEstado("No se pudo guardar el cambio de pantalla.", "error");
          return;
        }

        batallaActual = null;
        UI.limpiarPantallaBatalla();
        actualizarControlBatalla(false);
        UI.mostrarEstado(
          "Pantalla limpiada y contador reiniciado a 0; la próxima batalla será 1/3. Se conservan el historial y la clasificación.",
          "ok"
        );
      });
    }

    // Nueva batalla (botón INICIAR)
    const btnIniciar = document.getElementById("btn-iniciar");
    if (btnIniciar) {
      btnIniciar.addEventListener("click", () => {
        window.Sonidos.reproducir("inicio");
        actualizarControlBatalla(true);
        let batallaIniciada = false;
        try {
          batallaIniciada = generarBatalla("aleatoria");
        } finally {
          if (!batallaIniciada) actualizarControlBatalla(false);
        }
      });
    }

    // Menú desplegable de navegación
    const btnMenu = document.getElementById("btn-menu");
    const menuLista = document.getElementById("menu-lista");
    if (btnMenu && menuLista) {
      btnMenu.addEventListener("click", (e) => {
        e.stopPropagation();
        menuLista.classList.toggle("abierto");
      });
      document.addEventListener("click", (e) => {
        if (!menuLista.contains(e.target) && !btnMenu.contains(e.target)) {
          menuLista.classList.remove("abierto");
        }
      });
      menuLista.querySelectorAll(".nav-btn").forEach(b => {
        b.addEventListener("click", () => menuLista.classList.remove("abierto"));
      });
    }

    // Filtros clasificación (nacional / comunidad / provincia)
    document.getElementById("sec-clasificacion").addEventListener("click", (e) => {
      if (e.target.matches(".filtro")) {
        document.querySelectorAll("#sec-clasificacion .filtro").forEach(f => f.classList.remove("active"));
        e.target.classList.add("active");
        renderClasificacion();
      }
    });

    // Filtros municipios
    const buscador = document.getElementById("buscador-municipios");
    const filtroCom = document.getElementById("filtro-comunidad");
    const filtroProv = document.getElementById("filtro-provincia");

    [buscador, filtroCom, filtroProv].forEach(el => {
      el.addEventListener("input", renderMunicipios);
      el.addEventListener("change", renderMunicipios);
    });

    // Historial: limpiar
    document.getElementById("btn-limpiar-historial").addEventListener("click", () => {
      if (confirm("¿Borrar todo el historial de batallas? (se mantienen los puntos y la clasificación)")) {
        estado.historial = [];
        // Resetear contadores de liga de cada municipio
        estado.municipios.forEach(m => {
          m.partidosJugados = 0;
          m.victorias = 0;
          m.empates = 0;
          m.derrotas = 0;
          m.puntos = 0;
        });
        estado.partidosTotales = 0;
        Storage.guardar(estado);
        sincronizarMunicipiosBase();
        renderHistorial();
        UI.mostrarEstado("Historial borrado.");
      }
    });

    // Configuración: exportar
    document.getElementById("btn-exportar").addEventListener("click", () => {
      const datos = JSON.stringify(estado, null, 2);
      const blob = new Blob([datos], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "espanaenguerra_export_" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById("btn-descargar-creditos").addEventListener("click", () => {
      const atribuciones = municipiosBase
        .filter(m => m.image && m.imageCredit && m.imageLicense && m.imageSource)
        .map(m => `${m.name}: ${m.imageCredit} (${m.imageLicense}) — ${m.imageSource}`)
        .join("\r\n");
      const blob = new Blob(["\uFEFF", atribuciones], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "creditos-imagenes-espana-en-guerra.txt";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      UI.mostrarEstado("Atribuciones descargadas para la descripción del vídeo.", "ok");
    });

    // Configuración: importar
    document.getElementById("btn-importar").addEventListener("click", () => {
      document.getElementById("input-importar").click();
    });
    document.getElementById("input-importar").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const importado = JSON.parse(ev.target.result);
          if (!importado || !importado.municipios) throw new Error("Formato inválido");
          estado = importado;
              sincronizarDatosMuestra(estado, true);
              rangos = calcularRangosDesdeMunicipios(estado.municipios);
              estado.rangos = rangos;
          Storage.guardar(estado);
          municipiosBase = estado.municipios.map(m => ({
            id: m.id,
            name: m.nombre,
            province: m.provincia,
            autonomousCommunity: m.comunidad,
            population: Number(m.poblacion) || 0,
            surface: Number(m.superficie) || 0,
            populationYear: m.populationYear,
            populationSource: m.populationSource,
            surfaceSource: m.surfaceSource,
            image: m.image,
            imageCredit: m.imageCredit,
            imageLicense: m.imageLicense,
            imageSource: m.imageSource,
            provisional: m.provisional,
          }));
          UI.renderFiltrosTerritoriales(municipiosBase);
          actualizarResumenMunicipios();
          UI.mostrarEstado("Datos importados correctamente.", "ok");
        } catch (err) {
          console.error(err);
          UI.mostrarEstado("Error al importar el archivo.", "error");
        }
      };
      reader.readAsText(file);
    });

    // Configuración: reiniciar
    document.getElementById("btn-reiniciar").addEventListener("click", () => {
      if (confirm("¿Reiniciar toda la competición? Se borrarán clasificaciones e historial.")) {
        Storage.reiniciar();
        location.reload();
      }
    });

    // Configuración: recargar municipios de muestra
    document.getElementById("btn-recargar-municipios").addEventListener("click", () => {
      municipiosBase = window.MUNICIPIOS_MUESTRA;
      rangos = window.calcularRangos(municipiosBase);
      estado = window.estadoInicial(municipiosBase, rangos);
      Storage.guardar(estado);
      UI.renderFiltrosTerritoriales(municipiosBase);
      actualizarResumenMunicipios();
      UI.mostrarEstado("Municipios de muestra recargados.", "ok");
    });
  }

  // Arranque
  iniciar();

})();
