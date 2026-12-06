// ============================================================
// ESPAÑA EN GUERRA — Aplicación principal
// ============================================================

(function () {
  "use strict";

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
      rangos = guardado.rangos || calcularRangosDesdeMunicipios(estado.municipios);
      // Reconstruir lista base a partir de los municipios guardados
      municipiosBase = estado.municipios.map(m => ({
        id: m.id,
        name: m.nombre,
        province: m.provincia,
        autonomousCommunity: m.comunidad,
        population: Number(m.poblacion) || 0,
        surface: Number(m.superficie) || 0,
        provisional: m.provisional,
      }));
    } else {
      // Primera ejecución: usar muestra y calcular rangos
      municipiosBase = window.MUNICIPIOS_MUESTRA;
      rangos = window.calcularRangos(municipiosBase);
      estado = window.estadoInicial(municipiosBase, rangos);
      Storage.guardar(estado);
    }

    // Configurar UI de filtros territoriales
    UI.renderFiltrosTerritoriales(municipiosBase);

    // Configurar listeners
    configurarListeners();

    // Arrancar en pantalla de batalla
    UI.mostrarSeccion("batalla");

    // Si hay una última batalla guardada, renderizarla (resultados reproducibles
    // tras recargar la página). Si no, generar una nueva.
    if (estado.ultimaBatalla) {
      renderPantallaBatalla(estado.ultimaBatalla);
      batallaActual = estado.ultimaBatalla;
    } else {
      generarBatalla("aleatoria");
    }
  }

  function calcularRangosDesdeMunicipios(municipios) {
    return window.calcularRangos(municipios.map(m => ({
      population: m.poblacion,
      surface: m.superficie,
    })));
  }

  // ----------------------------------------------------------
  // Generación de batalla
  // ----------------------------------------------------------
  function generarBatalla(tipo) {
    let munA, munB;

    switch (tipo) {
      case "aleatoria": {
        const par = window.seleccionarAleatorios(
          municipiosBase,
          estado.ultimaBatalla,
          estado.configuracion.evitarRepetidosConsecutivos
        );
        if (!par) throw new Error("No hay suficientes municipios");
        munA = par[0];
        munB = par[1];
        break;
      }
      case "comunidad": {
        const comunidades = [...new Set(municipiosBase.map(m => m.autonomousCommunity))];
        const comunidad = comunidades[Math.floor(Math.random() * comunidades.length)];
        const miembros = municipiosBase.filter(m => m.autonomousCommunity === comunidad);
        if (miembros.length < 2) {
          const par = window.seleccionarAleatorios(municipiosBase, estado.ultimaBatalla, true);
          munA = par[0]; munB = par[1];
        } else {
          const i = Math.floor(Math.random() * miembros.length);
          let j = Math.floor(Math.random() * miembros.length);
          while (j === i && miembros.length > 1) j = Math.floor(Math.random() * miembros.length);
          munA = miembros[i];
          munB = miembros[j];
        }
        break;
      }
      case "provincia": {
        const provincias = [...new Set(municipiosBase.map(m => m.province))];
        const provincia = provincias[Math.floor(Math.random() * provincias.length)];
        const miembros = municipiosBase.filter(m => m.province === provincia);
        if (miembros.length < 2) {
          const par = window.seleccionarAleatorios(municipiosBase, estado.ultimaBatalla, true);
          munA = par[0]; munB = par[1];
        } else {
          const i = Math.floor(Math.random() * miembros.length);
          let j = Math.floor(Math.random() * miembros.length);
          while (j === i && miembros.length > 1) j = Math.floor(Math.random() * miembros.length);
          munA = miembros[i];
          munB = miembros[j];
        }
        break;
      }
      case "especial": {
        const { pequenos, grandes } = window.separarPorTamano(municipiosBase, 50000);
        if (pequenos.length === 0 || grandes.length === 0) {
          const par = window.seleccionarAleatorios(municipiosBase, estado.ultimaBatalla, true);
          munA = par[0]; munB = par[1];
        } else {
          munA = pequenos[Math.floor(Math.random() * pequenos.length)];
          munB = grandes[Math.floor(Math.random() * grandes.length)];
          if (munA.id === munB.id) {
            const par = window.seleccionarAleatorios(municipiosBase, estado.ultimaBatalla, true);
            munA = par[0]; munB = par[1];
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
      UI.mostrarEstado("No hay suficientes municipios para generar una batalla.", "error");
      return;
    }

    // Preparar datos de batalla: normalizaciones, suerte, bonificación, poder final
    const datos = window.prepararDatosBatalla(munA, munB, rangos);

    // Resolver batalla basada en diferencia de poder
    const resultado = window.resolverBatalla(datos.municipioA.poder, datos.municipioB.poder);

    // Construir objeto de batalla completo (con todos los valores para persistencia)
    const batalla = {
      id: "b_" + Date.now(),
      episodio: estado.episodio,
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
        pobNorm: datos.municipioB.pobNorm,
        supNorm: datos.municipioB.supNorm,
        sue: datos.municipioB.sue,
        bon: datos.municipioB.bon,
        poder: datos.municipioB.poder,
        provisional: munB.provisional,
      },
      ...resultado,
    };

    // Actualizar clasificación (liga)
    window.actualizarClasificacion(estado, batalla);

    // Guardar en historial (con todos los valores para reproducibilidad)
    estado.historial.push(batalla);
    estado.ultimaBatalla = batalla;
    estado.partidosTotales += 1;

    // Avanzar episodio cada batalla
    estado.episodio += 1;

    // Persistir
    Storage.guardar(estado);

    // Guardar batalla actual para la UI
    batallaActual = batalla;

    // Renderizar pantalla de batalla (con animación slot)
    renderPantallaBatalla(batalla);

    // Sincronizar municipios base con datos de liga
    sincronizarMunicipiosBase();
  }

  function sincronizarMunicipiosBase() {
    // No hay campo de poder estático en municipios (el poder se calcula por batalla)
    // Los datos de liga ya están en estado.municipios
  }

  // ----------------------------------------------------------
  // Render de pantalla de batalla con animación tipo slot/ruleta
  // ----------------------------------------------------------
  function renderPantallaBatalla(batalla) {
    UI.renderCabeceraBatalla(batalla.episodio);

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
    ubicacionA.textContent = "Sorteando...";
    poderA.textContent = "?";
    statsA.innerHTML = "";
    nombreB.textContent = "";
    ubicacionB.textContent = "Sorteando...";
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

    // Animación slot: ambos empiezan al mismo tiempo, B termina 1.5s después
    UI.animarSlotMunicipio(
      nombreA, ubicacionA, poderA, statsA,
      {
        name: batalla.municipioA.nombre,
        province: batalla.municipioA.provincia,
        autonomousCommunity: batalla.municipioA.comunidad,
        pobNorm: batalla.municipioA.pobNorm,
        supNorm: batalla.municipioA.supNorm,
        sue: batalla.municipioA.sue,
        bon: batalla.municipioA.bon,
        poderFinal: batalla.municipioA.poder,
        provisional: batalla.municipioA.provisional,
      },
      municipiosBase,
      () => {
        // A terminó primero: aplicar clase de ganador/perdedor a A
        const estadoA = batalla.ganador === 'A' ? 'ganador' : batalla.ganador === 'B' ? 'perdedor' : null;
        UI.renderMunicipioCard("A", {
          name: batalla.municipioA.nombre,
          province: batalla.municipioA.provincia,
          autonomousCommunity: batalla.municipioA.comunidad,
          pobNorm: batalla.municipioA.pobNorm,
          supNorm: batalla.municipioA.supNorm,
          sue: batalla.municipioA.sue,
          bon: batalla.municipioA.bon,
          poderFinal: batalla.municipioA.poder,
          provisional: batalla.municipioA.provisional,
        }, estadoA);
      }
    );

    UI.animarSlotMunicipio(
      nombreB, ubicacionB, poderB, statsB,
      {
        name: batalla.municipioB.nombre,
        province: batalla.municipioB.provincia,
        autonomousCommunity: batalla.municipioB.comunidad,
        pobNorm: batalla.municipioB.pobNorm,
        supNorm: batalla.municipioB.supNorm,
        sue: batalla.municipioB.sue,
        bon: batalla.municipioB.bon,
        poderFinal: batalla.municipioB.poder,
        provisional: batalla.municipioB.provisional,
      },
      municipiosBase,
      () => {
        // Al terminar la fuerza de B, aplicar su estado visual.
        const estadoA = batalla.ganador === 'A' ? 'ganador' : batalla.ganador === 'B' ? 'perdedor' : null;
        const estadoB = batalla.ganador === 'B' ? 'ganador' : batalla.ganador === 'A' ? 'perdedor' : null;

        UI.renderMunicipioCard("B", {
          name: batalla.municipioB.nombre,
          province: batalla.municipioB.provincia,
          autonomousCommunity: batalla.municipioB.comunidad,
          pobNorm: batalla.municipioB.pobNorm,
          supNorm: batalla.municipioB.supNorm,
          sue: batalla.municipioB.sue,
          bon: batalla.municipioB.bon,
          poderFinal: batalla.municipioB.poder,
          provisional: batalla.municipioB.provisional,
        }, estadoB);

        // Rehabilitar botón INICIAR
        const btnIniciar = document.getElementById("btn-iniciar");
        if (btnIniciar) btnIniciar.disabled = false;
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
    // nothing special yet
  }

  // ----------------------------------------------------------
  // Listeners
  // ----------------------------------------------------------
  function configurarListeners() {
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

    // Nueva batalla (botón INICIAR)
    const btnIniciar = document.getElementById("btn-iniciar");
    if (btnIniciar) {
      btnIniciar.addEventListener("click", () => {
        btnIniciar.disabled = true;
        generarBatalla("aleatoria");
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
      UI.mostrarEstado("Datos exportados.");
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
          rangos = estado.rangos || calcularRangosDesdeMunicipios(estado.municipios);
          Storage.guardar(estado);
          municipiosBase = estado.municipios.map(m => ({
            id: m.id,
            name: m.nombre,
            province: m.provincia,
            autonomousCommunity: m.comunidad,
            population: Number(m.poblacion) || 0,
            surface: Number(m.superficie) || 0,
            provisional: m.provisional,
          }));
          UI.renderFiltrosTerritoriales(municipiosBase);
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
      UI.mostrarEstado("Municipios de muestra recargados.", "ok");
    });
  }

  // Arranque
  iniciar();

})();
