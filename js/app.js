// ============================================================
// ESPAÑA EN GUERRA — Aplicación principal (KING OF THE WORLD)
// ============================================================

(function () {
  "use strict";

  // Estado de la competición
  let estado = null;
  let campeonato = null;
  let paises = [];
  let paisPorId = new Map();
  let batallaActual = null;
  let activeBattleController = null;
  let activeRouletteController = null;
  let activeIntroController = null;
  let activeBattleToken = 0;

  // ----------------------------------------------------------
  // Inicialización
  // ----------------------------------------------------------
  function iniciar() {
    paises = Array.isArray(window.PAISES_MUESTRA) ? window.PAISES_MUESTRA : [];
    paisPorId = new Map(paises.map(pais => [String(pais.id), pais]));

    const guardado = Storage.cargar();
    if (guardado) {
      estado = guardado;
      campeonato = estado.campeonato;
    } else {
      campeonato = window.Campeonato.crear(paises);
      estado = window.estadoInicial(campeonato);
      estado.campeonato = campeonato;
      Storage.guardar(estado);
    }

    // La referencia compartida garantiza que los cambios del motor se guardan.
    estado.campeonato = campeonato;

    configurarListeners();
    actualizarControlSonidos(window.Sonidos.activados());
    renderTodo();

    UI.mostrarSeccion("batalla");

    // La primera batalla siempre se inicia manualmente con ▶.
    if (estado.ultimaBatalla && !estado.pantallaBatallaLimpiada) {
      restaurarBatallaGuardada(estado.ultimaBatalla);
    } else {
      pantallaLimpia();
    }
  }

  function paisDe(id) {
    return paisPorId.get(String(id)) || null;
  }

  function nombrePais(id) {
    const pais = paisDe(id);
    return pais ? pais.name : String(id);
  }

  function participanteParaUI(id) {
    const pais = paisDe(id);
    if (!pais) {
      return { name: String(id), province: "", autonomousCommunity: "", image: "" };
    }
    return {
      name: pais.name,
      province: pais.province,
      autonomousCommunity: pais.autonomousCommunity,
      image: pais.image,
    };
  }

  function actualizarControlBatalla(enCurso, etiqueta) {
    const boton = document.getElementById("btn-iniciar");
    if (!boton) return;

    boton.disabled = enCurso;
    boton.setAttribute("aria-busy", String(enCurso));
    boton.setAttribute(
      "aria-label",
      etiqueta || (enCurso ? "Battle in progress" : "Start next battle")
    );
  }

  function anunciarEstadoBatalla(texto) {
    const elemento = document.getElementById("arena-evento");
    if (!elemento) return;
    elemento.textContent = texto;
  }

  function etiquetaEpisodio(descriptor) {
    if (!descriptor || descriptor.tipo !== "clasificacion") return "";
    const numero = Math.min(descriptor.completadas + 1, descriptor.total);
    return `EPISODE ${numero}/${descriptor.total} · GROUP STAGE · GROUP ${window.Campeonato.letraGrupo(descriptor.grupoId)}`;
  }

  function normalizarEtiquetaEpisodio(etiqueta) {
    return String(etiqueta || "")
      .replace(/\bBATALLA\b/g, "EPISODE")
      .replace(/\bGRUPO\b/g, "GROUP");
  }

  function etiquetaEpisodioGuardada(batalla) {
    const guardada = normalizarEtiquetaEpisodio(batalla && batalla.etiquetaBatalla);
    if (guardada) {
      return guardada.includes("GROUP STAGE")
        ? guardada
        : guardada.replace(/·\s*GROUP\b/, "· GROUP STAGE · GROUP");
    }
    const coincidencia = /^G(\d+)-B(\d+)$/.exec(String((batalla && batalla.id) || ""));
    if (!coincidencia) return "EPISODE";
    const grupo = Number(coincidencia[1]);
    const numero = Number(coincidencia[2]);
    const episodio = (grupo - 1) * 2 + numero;
    return `EPISODE ${episodio}/26 · GROUP STAGE · GROUP ${window.Campeonato.letraGrupo(grupo)}`;
  }

  // ----------------------------------------------------------
  // Descripción del siguiente enfrentamiento
  // ----------------------------------------------------------
  function describirSiguienteBatalla() {
    const descriptor = window.Campeonato.obtenerSiguienteBatalla(campeonato);
    if (!descriptor) {
      const campeon = campeonato.bracket && campeonato.bracket.campeon;
      anunciarEstadoBatalla(campeon
        ? `Championship complete! ${nombrePais(campeon)} is the champion.`
        : "Championship complete. Check the Championship section.");
      return;
    }

    if (descriptor.tipo === "clasificacion") {
      const grupo = window.Campeonato.letraGrupo(descriptor.grupoId);
      anunciarEstadoBatalla(
        `Next: Group ${grupo} · Episode ${descriptor.numero} · ${descriptor.participantes.length} countries. Press ▶.`
      );
      return;
    }

    const [a, b] = descriptor.participantes.map(nombrePais);
    if (descriptor.tipo === "repesca") {
      anunciarEstadoBatalla(`Next: Repechage · ${a} vs ${b}. Press ▶.`);
      return;
    }
    if (descriptor.tipo === "bracket") {
      anunciarEstadoBatalla(`Next: ${descriptor.rondaNombre} · ${a} vs ${b}. Press ▶.`);
      return;
    }
    anunciarEstadoBatalla(`Next: Preliminary ${descriptor.id} · ${a} vs ${b}. Press ▶.`);
  }

  function pantallaLimpia() {
    UI.limpiarPantallaBatalla();
    describirSiguienteBatalla();
    actualizarControlBatalla(false);
  }

  // ----------------------------------------------------------
  // Flujo de batalla
  // ----------------------------------------------------------
  function iniciarSiguienteBatalla() {
    if (activeBattleController || activeRouletteController || activeIntroController) return;

    const descriptor = window.Campeonato.obtenerSiguienteBatalla(campeonato);
    if (!descriptor) {
      mostrarCampeonatoCompleto();
      return;
    }

    // La intro con "Comenta tu pueblo" solo aparece una vez en toda la partida.
    if (!estado.introVista) {
      actualizarControlBatalla(true, "Presenting the championship");
      const mostrada = mostrarIntro(() => {
        estado.introVista = true;
        Storage.guardar(estado);
        lanzarBatalla(descriptor);
      });
      if (mostrada) window.Sonidos.reproducir("intro-episodio");
      return;
    }

    lanzarBatalla(descriptor);
  }

  function lanzarBatalla(descriptor) {
    actualizarControlBatalla(true, "Preparing battle");

    const ids = descriptor.participantes.map(String);
    const participantesUI = ids.map(participanteParaUI);
    const semilla = generarSemilla();
    const esClasificacion = descriptor.tipo === "clasificacion";
    const etiquetaBatalla = etiquetaEpisodio(descriptor);

    const ejecutar = () => {
      const bodyCount = Math.max(2, Math.min(8, ids.length));
      const simulacion = window.BattleSimulation.create(semilla, { bodyCount });
      const token = ++activeBattleToken;

      activeBattleController = window.BattleView.run(simulacion, participantesUI, {
        multiLabel: etiquetaBatalla,
        onEvent(event) {
          if (event.type === "heal") window.Sonidos.reproducir("curacion");
          else if (event.type === "boost") window.Sonidos.reproducir("aceleracion");
          else if (
            event.type === "spike" ||
            event.type === "blade" ||
            event.type === "collision"
          ) {
            window.Sonidos.reproducir("impacto");
          }
        },
      });

      activeBattleController.promise.then(resultado => {
        if (resultado.cancelled || token !== activeBattleToken) return;
        activeBattleController = null;
        finalizarBatalla(descriptor, ids, participantesUI, simulacion, resultado, semilla);
      }).catch(error => {
        if (token !== activeBattleToken) return;
        activeBattleController = null;
        console.error("[Batalla] No se pudo completar la simulación:", error);
        anunciarEstadoBatalla("Simulation failed. You can try again with ▶.");
        actualizarControlBatalla(false);
      });
    };

    if (esClasificacion) {
      // En batallas de 8/7 se presenta directamente la lista de supervivientes.
      ejecutar();
      return;
    }

    iniciarSorteoDuelo(participantesUI, ejecutar);
  }

  function iniciarSorteoDuelo(participantes, onComplete) {
    const nombresFinales = participantes.map(participante => ({ name: participante.name }));
    const duracionRuleta = 2800;

    const limpiarAnimacionNombres = () => {
      ["a", "b"].forEach(lado => {
        const nombre = document.getElementById(`nombre-${lado}`);
        if (nombre) nombre.classList.remove("nombre-slot");
      });
    };

    const animarNombres = () => {
      ["a", "b"].forEach(lado => {
        const nombre = document.getElementById(`nombre-${lado}`);
        if (!nombre) return;
        nombre.classList.remove("nombre-slot");
        void nombre.offsetWidth;
        nombre.classList.add("nombre-slot");
      });
    };

    window.BattleView.prepareRoulette(participantes);

    const fijarParticipantes = () => {
      limpiarAnimacionNombres();
      window.BattleView.updateRouletteNames(nombresFinales);
      window.Sonidos.fijarRuleta("municipios");
      window.BattleView.fixRoulette(participantes);
      onComplete();
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      fijarParticipantes();
      return;
    }

    const controlador = {
      timeout: null,
      cancel() {
        if (this.timeout !== null) clearTimeout(this.timeout);
        limpiarAnimacionNombres();
        const enfrentamiento = document.getElementById("arena-enfrentamiento");
        if (enfrentamiento) enfrentamiento.classList.remove("sorteando");
      },
    };
    const inicio = performance.now();
    activeRouletteController = controlador;

    const girar = () => {
      if (activeRouletteController !== controlador) return;
      try {
        const progreso = Math.min((performance.now() - inicio) / duracionRuleta, 1);
        if (progreso >= 1) {
          activeRouletteController = null;
          fijarParticipantes();
          return;
        }

        const primero = paises[Math.floor(Math.random() * paises.length)];
        let segundo = paises[Math.floor(Math.random() * paises.length)];
        if (!primero || !segundo) return;
        if (segundo.id === primero.id) {
          segundo = paises[(paises.indexOf(primero) + 1) % paises.length];
        }

        const intervalo = 50 + progreso * progreso * 320;
        window.BattleView.updateRouletteNames([
          { name: primero.name },
          { name: segundo.name },
        ]);
        animarNombres();
        window.Sonidos.pasoRuleta("municipios", intervalo);
        controlador.timeout = setTimeout(girar, intervalo);
      } catch (error) {
        activeRouletteController = null;
        controlador.cancel();
        const enfrentamiento = document.getElementById("arena-enfrentamiento");
        if (enfrentamiento) enfrentamiento.classList.remove("sorteando");
        console.error("[Sorteo] Falló la ruleta:", error);
        window.BattleView.clear();
        anunciarEstadoBatalla("Could not complete the draw. You can try again.");
        actualizarControlBatalla(false);
      }
    };

    girar();
  }

  function finalizarBatalla(descriptor, ids, participantesUI, simulacion, resultado, semilla) {
    const esClasificacion = descriptor.tipo === "clasificacion";
    const etiquetaBatalla = etiquetaEpisodio(descriptor);
    const fecha = new Date().toISOString();
    let batallaGuardada = null;

    try {
      if (esClasificacion) {
        const clasificacion = resultado.classification.map(indice => String(ids[indice]));
        const eliminaciones = resultado.eliminationOrder.map(indice => String(ids[indice]));
        window.Campeonato.registrarResultado(campeonato, descriptor, {
          clasificacion,
          eliminaciones,
          duracion: resultado.duration,
          semilla,
          motivoFinal: resultado.reason,
        });

        batallaGuardada = {
          id: descriptor.id,
          fase: descriptor.tipo,
          etiqueta: UI.ETIQUETAS_CAMPEONATO.clasificacion,
          descripcion: `Grupo ${window.Campeonato.letraGrupo(descriptor.grupoId)} · Batalla ${descriptor.numero} · ${ids.length} países`,
          etiquetaBatalla,
          fecha,
          semilla,
          bodyCount: ids.length,
          participantes: ids,
          nombres: ids.map(nombrePais),
          clasificacion,
          ganadorId: clasificacion[0],
          duracion: resultado.duration,
          motivoFinal: resultado.reason,
        };
      } else {
        const winnerIndex = Number.isInteger(resultado.winnerIndex)
          ? resultado.winnerIndex
          : resultado.winner === "A" ? 0 : 1;
        const ganador = String(ids[winnerIndex]);
        const perdedor = String(ids[1 - winnerIndex]);
        window.Campeonato.registrarResultado(campeonato, descriptor, {
          ganador,
          perdedor,
          duracion: resultado.duration,
          semilla,
          motivoFinal: resultado.reason,
        });

        const esRepesca = descriptor.tipo === "repesca";
        const esBracket = descriptor.tipo === "bracket";
        batallaGuardada = {
          id: descriptor.id,
          fase: descriptor.tipo,
          etiqueta: esRepesca
            ? UI.ETIQUETAS_CAMPEONATO.repesca
            : esBracket
              ? descriptor.rondaNombre
              : UI.ETIQUETAS_CAMPEONATO.preliminar,
          descripcion: esRepesca
            ? `Repesca · ${nombrePais(ids[0])} vs ${nombrePais(ids[1])}`
            : esBracket
              ? `${descriptor.rondaNombre} · ${nombrePais(ids[0])} vs ${nombrePais(ids[1])}`
              : `Preliminar ${descriptor.id} · ${nombrePais(ids[0])} vs ${nombrePais(ids[1])}`,
          fecha,
          semilla,
          bodyCount: ids.length,
          participantes: ids,
          nombres: ids.map(nombrePais),
          ganadorId: ganador,
          ganadorLado: resultado.winner,
          vidaFinalA: simulacion.state.bodies[0] ? simulacion.state.bodies[0].hp : 0,
          vidaFinalB: simulacion.state.bodies[1] ? simulacion.state.bodies[1].hp : 0,
          duracion: resultado.duration,
          motivoFinal: resultado.reason,
        };
      }
    } catch (error) {
      console.error("[Campeonato] No se pudo registrar el resultado:", error);
      anunciarEstadoBatalla("Could not record the result. Check the saved game.");
      actualizarControlBatalla(false);
      return;
    }

    estado.historial.push(batallaGuardada);
    estado.ultimaBatalla = batallaGuardada;
    estado.partidosTotales = (estado.partidosTotales || 0) + 1;
    estado.pantallaBatallaLimpiada = false;
    batallaActual = batallaGuardada;

    const guardado = Storage.guardar(estado);

    if (esClasificacion) {
      window.BattleView.renderResult(simulacion.state, participantesUI);
    } else {
      window.BattleView.renderResult(simulacion.state, participantesUI, {
        ganador: batallaGuardada.ganadorLado,
        vidaFinalA: batallaGuardada.vidaFinalA,
        vidaFinalB: batallaGuardada.vidaFinalB,
      });
    }

    window.Sonidos.reproducir("resultado");
    renderCampeonato();
    renderHistorial();
    renderEstadisticas();
    actualizarControlBatalla(false);

    if (!guardado) {
      console.error("[Batalla] El resultado no se pudo guardar en el almacenamiento local.");
    }

    if (campeonato.fase === window.Campeonato.FASES.FINALIZADO) {
      anunciarEstadoBatalla(
        `Championship complete! ${nombrePais(campeonato.bracket.campeon)} is the champion.`
      );
    } else if (descriptor.tipo === "repesca") {
      anunciarEstadoBatalla(
        "Round of 64 generated. 52 direct qualifiers + 11 preliminary winners + 1 repechage winner."
      );
    }
  }

  function mostrarCampeonatoCompleto() {
    renderCampeonato();
    UI.mostrarSeccion("campeonato");
    UI.mostrarCampeonatoTab("ronda64");
    actualizarControlBatalla(false);
    const campeon = campeonato.bracket && campeonato.bracket.campeon;
    UI.mostrarEstado(
      campeon
        ? `Campeonato completado. Campeón: ${nombrePais(campeon)}.`
        : "El campeonato ha finalizado.",
      "ok"
    );
  }

  function restaurarBatallaGuardada(batalla) {
    if (!batalla || !Array.isArray(batalla.participantes) || !Number.isFinite(batalla.semilla)) {
      pantallaLimpia();
      return;
    }

    const ids = batalla.participantes.map(String);
    const participantesUI = ids.map(participanteParaUI);
    let simulacion = null;
    try {
      simulacion = window.BattleSimulation.create(batalla.semilla, {
        bodyCount: batalla.bodyCount || Math.max(2, Math.min(8, ids.length)),
      });
      simulacion.runToEnd();
    } catch (error) {
      console.warn("[Batalla] No se pudo restaurar el último resultado:", error);
      pantallaLimpia();
      return;
    }

    if (batalla.fase === "clasificacion") {
      window.BattleView.setMultiLabel(etiquetaEpisodioGuardada(batalla));
      window.BattleView.renderResult(simulacion.state, participantesUI);
    } else {
      window.BattleView.renderResult(simulacion.state, participantesUI, {
        ganador: batalla.ganadorLado || "A",
        vidaFinalA: batalla.vidaFinalA,
        vidaFinalB: batalla.vidaFinalB,
      });
    }

    actualizarControlBatalla(false);
  }

  function generarSemilla() {
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const semilla = new Uint32Array(1);
      window.crypto.getRandomValues(semilla);
      return semilla[0];
    }
    return (Date.now() ^ Math.floor(Math.random() * 0xFFFFFFFF)) >>> 0;
  }

  function cancelarBatallaEnCurso() {
    if (
      !activeBattleController &&
      !activeRouletteController &&
      !activeIntroController
    ) return;

    activeBattleToken += 1;
    if (activeIntroController) {
      activeIntroController.cancel();
      activeIntroController = null;
    }
    if (activeRouletteController) {
      activeRouletteController.cancel();
      activeRouletteController = null;
    }
    if (activeBattleController) {
      activeBattleController.cancel();
      activeBattleController = null;
    }
    actualizarControlBatalla(false);
  }

  // ----------------------------------------------------------
  // Intro inicial
  // ----------------------------------------------------------
  function mostrarIntro(onComplete) {
    const overlay = document.getElementById("episodio-intro");
    const emblema = overlay && overlay.querySelector(".episodio-intro__emblema");
    const contenido = overlay && overlay.querySelector(".episodio-intro__contenido");

    if (!overlay || !emblema || !contenido) {
      console.error("[Intro] No se encontró el elemento del emblema.");
      onComplete();
      return false;
    }

    let finalizado = false;
    let temporizador = null;

    const limpiar = () => {
      if (temporizador !== null) clearTimeout(temporizador);
      emblema.removeEventListener("load", iniciarAnimacion);
      emblema.removeEventListener("error", fallarCarga);
      contenido.removeEventListener("animationend", finalizar);
      overlay.classList.remove("visible", "episodio-intro--batalla");
      overlay.setAttribute("aria-hidden", "true");
      if (activeIntroController === controlador) activeIntroController = null;
    };

    const completar = () => {
      if (finalizado) return;
      finalizado = true;
      limpiar();
      onComplete();
    };

    const finalizar = evento => {
      if (evento && evento.target !== contenido) return;
      completar();
    };

    const fallarCarga = () => {
      if (finalizado) return;
      finalizado = true;
      limpiar();
      console.error("[Intro] No se pudo cargar el emblema del campeonato.");
      anunciarEstadoBatalla("Could not load the emblem. Press ▶ to retry.");
      actualizarControlBatalla(false);
    };

    const iniciarAnimacion = () => {
      if (finalizado) return;
      if (temporizador !== null) clearTimeout(temporizador);
      overlay.setAttribute("aria-label", "KING OF THE WORLD");
      overlay.setAttribute("aria-hidden", "false");
      overlay.classList.remove("episodio-intro--batalla");
      overlay.classList.add("visible");

      const duracionTexto = window.getComputedStyle(contenido).animationDuration.split(",")[0].trim();
      const duracion = duracionTexto.endsWith("ms")
        ? Number.parseFloat(duracionTexto)
        : Number.parseFloat(duracionTexto) * 1000;
      temporizador = window.setTimeout(
        () => finalizar(),
        (Number.isFinite(duracion) ? duracion : 2500) + 150
      );
    };

    const controlador = {
      cancel() {
        if (finalizado) return;
        finalizado = true;
        limpiar();
      },
    };

    activeIntroController = controlador;
    contenido.addEventListener("animationend", finalizar);

    if (emblema.complete) {
      if (emblema.naturalWidth === 0) fallarCarga();
      else iniciarAnimacion();
    } else {
      emblema.addEventListener("load", iniciarAnimacion, { once: true });
      emblema.addEventListener("error", fallarCarga, { once: true });
      temporizador = window.setTimeout(fallarCarga, 10000);
    }

    return !finalizado;
  }

  // ----------------------------------------------------------
  // Renderizado de secciones
  // ----------------------------------------------------------
  function renderTodo() {
    UI.renderFiltrosTerritoriales(paises);
    renderCampeonato();
    renderMunicipios();
    renderHistorial();
    renderEstadisticas();
    renderConfiguracion();
  }

  function renderCampeonato() {
    const obtenerPais = id => paisDe(id);
    UI.renderCampeonatoResumen(campeonato, "campeonato-resumen");
    UI.renderCampeonatoGrupos(campeonato, "campeonato-grupos", obtenerPais);
    UI.renderCampeonatoPreliminar(campeonato, "campeonato-preliminar", obtenerPais);
    UI.renderCampeonatoRepesca(campeonato, "campeonato-repesca", obtenerPais);
    UI.renderCampeonatoRonda64(campeonato, "campeonato-ronda64", obtenerPais);
  }

  function renderMunicipios() {
    const buscador = document.getElementById("buscador-municipios");
    const filtroComunidad = document.getElementById("filtro-comunidad");
    const filtroProvincia = document.getElementById("filtro-provincia");

    const lista = paises.map(pais => ({
      id: pais.id,
      nombre: pais.name,
      province: pais.province,
      autonomousCommunity: pais.autonomousCommunity,
      poblacion: pais.population,
      superficie: pais.surface,
    }));

    UI.renderListaMunicipios(
      lista,
      "municipios-contenido",
      buscador ? buscador.value : "",
      filtroComunidad ? filtroComunidad.value : "todos",
      filtroProvincia ? filtroProvincia.value : "todos"
    );
  }

  function renderHistorial() {
    UI.renderHistorial(estado.historial, "historial-contenido");
  }

  function renderEstadisticas() {
    UI.renderEstadisticasCampeonato(campeonato, estado, "estadisticas-contenido");
  }

  function renderConfiguracion() {
    actualizarControlModoGrabacion(document.body.classList.contains("modo-grabacion"));
    actualizarControlSonidos(window.Sonidos.activados());
    const resumen = window.Campeonato.resumen(campeonato);
    const resumenElemento = document.getElementById("resumen-municipios");
    if (resumenElemento) {
      resumenElemento.textContent =
        `${paises.length} países · ${resumen.grupos} grupos · ` +
        `${resumen.batallasClasificacionCompletadas}/${resumen.batallasClasificacion} batallas de clasificación.`;
    }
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
    window.addEventListener("pagehide", cancelarBatallaEnCurso);

    document.addEventListener("click", evento => {
      const boton = evento.target.closest("button");
      if (!boton || boton.disabled || boton.id === "btn-iniciar") return;
      window.Sonidos.reproducir(boton.classList.contains("nav-btn") ? "navegacion" : "boton");
    }, true);

    // Navegación principal
    document.querySelectorAll(".nav-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const seccion = btn.dataset.section;
        UI.mostrarSeccion(seccion);

        if (seccion === "campeonato") renderCampeonato();
        if (seccion === "municipios") renderMunicipios();
        if (seccion === "historial") renderHistorial();
        if (seccion === "estadisticas") renderEstadisticas();
        if (seccion === "configuracion") renderConfiguracion();
      });
    });

    // Pestañas del campeonato
    document.querySelectorAll("[data-campeonato-tab]").forEach(boton => {
      boton.addEventListener("click", () => {
        UI.mostrarCampeonatoTab(boton.dataset.campeonatoTab);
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

    // Botón ▶: disputa la siguiente batalla del campeonato
    const btnIniciar = document.getElementById("btn-iniciar");
    if (btnIniciar) {
      btnIniciar.addEventListener("click", () => {
        iniciarSiguienteBatalla();
      });
    }

    // Menú desplegable
    const btnMenu = document.getElementById("btn-menu");
    const menuLista = document.getElementById("menu-lista");
    if (btnMenu && menuLista) {
      btnMenu.addEventListener("click", evento => {
        evento.stopPropagation();
        menuLista.classList.toggle("abierto");
      });
      document.addEventListener("click", evento => {
        if (!menuLista.contains(evento.target) && !btnMenu.contains(evento.target)) {
          menuLista.classList.remove("abierto");
        }
      });
      menuLista.querySelectorAll(".nav-btn").forEach(boton => {
        boton.addEventListener("click", () => menuLista.classList.remove("abierto"));
      });
    }

    // Filtros de países
    const buscador = document.getElementById("buscador-municipios");
    const filtroComunidad = document.getElementById("filtro-comunidad");
    const filtroProvincia = document.getElementById("filtro-provincia");
    [buscador, filtroComunidad, filtroProvincia].forEach(elemento => {
      if (!elemento) return;
      elemento.addEventListener("input", renderMunicipios);
      elemento.addEventListener("change", renderMunicipios);
    });

    // Historial: limpiar solo el registro, sin tocar el campeonato
    const btnLimpiarHistorial = document.getElementById("btn-limpiar-historial");
    if (btnLimpiarHistorial) {
      btnLimpiarHistorial.addEventListener("click", () => {
        if (activeBattleController) {
          UI.mostrarEstado("Espera a que termine la batalla antes de limpiar el historial.", "error");
          return;
        }
        if (confirm("¿Borrar el historial de batallas? El campeonato y sus resultados se conservan.")) {
          estado.historial = [];
          estado.ultimaBatalla = null;
          estado.pantallaBatallaLimpiada = true;
          estado.partidosTotales = contarBatallasDisputadas();
          Storage.guardar(estado);
          renderHistorial();
          pantallaLimpia();
          UI.mostrarEstado("Historial borrado. El campeonato se conserva.", "ok");
        }
      });
    }

    // Exportar partida
    const btnExportar = document.getElementById("btn-exportar");
    if (btnExportar) {
      btnExportar.addEventListener("click", () => {
        try {
          const datos = JSON.stringify(estado, null, 2);
          const blob = new Blob([datos], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const enlace = document.createElement("a");
          enlace.href = url;
          enlace.download = `king_of_the_world_${new Date().toISOString().slice(0, 10)}.json`;
          document.body.appendChild(enlace);
          enlace.click();
          enlace.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          UI.mostrarEstado("Partida del campeonato exportada.", "ok");
        } catch (error) {
          console.error("[Exportación] No se pudo exportar la partida:", error);
          UI.mostrarEstado("No se pudo exportar la partida.", "error");
        }
      });
    }

    // Créditos de banderas
    const btnCreditos = document.getElementById("btn-descargar-creditos");
    if (btnCreditos) {
      btnCreditos.addEventListener("click", () => {
        const atribuciones = paises
          .filter(pais => pais.image && pais.imageCredit && pais.imageLicense && pais.imageSource)
          .map(pais => `${pais.name}: ${pais.imageCredit} (${pais.imageLicense}) — ${pais.imageSource}`)
          .join("\r\n");
        const blob = new Blob(["\uFEFF", atribuciones], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement("a");
        enlace.href = url;
        enlace.download = "creditos-banderas-espana-en-guerra.txt";
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        UI.mostrarEstado("Atribuciones descargadas para la descripción del vídeo.", "ok");
      });
    }

    // Importar partida
    const btnImportar = document.getElementById("btn-importar");
    const inputImportar = document.getElementById("input-importar");
    if (btnImportar && inputImportar) {
      btnImportar.addEventListener("click", () => inputImportar.click());
      inputImportar.addEventListener("change", evento => {
        const input = evento.target;
        if (activeBattleController || activeRouletteController || activeIntroController) {
          UI.mostrarEstado("Espera a que termine la batalla antes de importar una partida.", "error");
          input.value = "";
          return;
        }
        const file = input.files[0];
        if (!file) return;
        if (!window.confirm("Importar sustituirá la partida actual. ¿Continuar?")) {
          input.value = "";
          return;
        }

        const reader = new FileReader();
        reader.onerror = () => {
          console.error("[Importación] No se pudo leer el archivo:", reader.error);
          UI.mostrarEstado("No se pudo leer el archivo de la partida.", "error");
          input.value = "";
        };
        reader.onload = event => {
          try {
            const importado = Storage.prepararPartidaImportada(
              JSON.parse(String(event.target.result))
            );
            if (!Storage.guardar(importado)) {
              throw new Error("No se pudo guardar la partida importada en este dispositivo.");
            }

            estado = importado;
            campeonato = estado.campeonato;
            batallaActual = estado.pantallaBatallaLimpiada ? null : estado.ultimaBatalla;

            renderTodo();
            if (estado.ultimaBatalla && !estado.pantallaBatallaLimpiada) {
              restaurarBatallaGuardada(estado.ultimaBatalla);
            } else {
              pantallaLimpia();
            }
            UI.mostrarEstado("Partida importada y campeonato sincronizado.", "ok");
          } catch (error) {
            console.error("[Importación] No se pudo importar la partida:", error);
            UI.mostrarEstado(error.message || "No se pudo importar la partida.", "error");
          } finally {
            input.value = "";
          }
        };
        reader.readAsText(file);
      });
    }

    // Reiniciar campeonato
    const btnReiniciar = document.getElementById("btn-reiniciar");
    if (btnReiniciar) {
      btnReiniciar.addEventListener("click", () => {
        if (confirm("¿Reiniciar todo el campeonato? Se borrarán grupos, resultados e historial.")) {
          cancelarBatallaEnCurso();
          Storage.reiniciar();
          location.reload();
        }
      });
    }
  }

  function contarBatallasDisputadas() {
    const clasificacion = campeonato.grupos.reduce(
      (total, grupo) => total + grupo.batallas.filter(batalla => batalla.estado === "completada").length,
      0
    );
    const preliminar = campeonato.preliminar.enfrentamientos.filter(
      enfrentamiento => enfrentamiento.estado === "completada"
    ).length;
    const repesca = campeonato.preliminar.repesca.estado === "completada" ? 1 : 0;
    return clasificacion + preliminar + repesca;
  }

  // Arranque
  iniciar();
})();
