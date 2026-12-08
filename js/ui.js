// ============================================================
// ESPAÑA EN GUERRA — Interfaz gráfica (UI)
// ============================================================

const UI = {
  // ---------- Utilidades internas ----------

  /**
   * Escapa HTML para evitar inyección XSS al insertar datos dinámicos.
   */
  escapeHtml(texto) {
    if (texto == null) return "";
    const div = document.createElement("div");
    div.textContent = String(texto);
    return div.innerHTML;
  },

  /**
   * Crea un elemento DOM de forma segura, estableciendo su contenido de texto
     * sin usar innerHTML para evitar XSS.
   */
  crearElemento(tag, opciones = {}) {
    const el = document.createElement(tag);
    if (opciones.clase) el.className = opciones.clase;
    if (opciones.texto !== undefined) el.textContent = String(opciones.texto);
    if (opciones.html) el.innerHTML = opciones.html;
    if (opciones.atributos) {
      for (const [clave, valor] of Object.entries(opciones.atributos)) {
        el.setAttribute(clave, valor);
      }
    }
    return el;
  },

  /**
   * Obtiene un elemento DOM por id y lanza advertencia si no existe.
   */
  obtenerElemento(id) {
    const el = document.getElementById(id);
    if (!el) {
      console.warn("[UI] Elemento no encontrado: #" + id);
    }
    return el;
  },

  /**
   * Formatea un número con separadores de miles si es entero, o con un decimal si es flotante.
   */
  formatearNumero(valor) {
    if (valor == null || valor === "") return "—";
    const n = Number(valor);
    if (!Number.isFinite(n)) return "—";
    return n.toLocaleString("es-ES");
  },

  formatearTiempo(segundos) {
    if (segundos == null || !Number.isFinite(Number(segundos))) return "—";
    const decimasTotales = Math.round(Number(segundos) * 10);
    const minutos = Math.floor(decimasTotales / 600);
    const decimasRestantes = decimasTotales % 600;
    const segundosEnteros = Math.floor(decimasRestantes / 10);
    const decima = decimasRestantes % 10;
    return `${String(minutos).padStart(2, "0")}:${String(segundosEnteros).padStart(2, "0")}.${decima}`;
  },

  /**
   * Normaliza el nombre de la comunidad autónoma para consistencia.
   */
  normalizarComunidad(municipio) {
    return municipio.autonomousCommunity || municipio.comunidad || "—";
  },

  /**
   * Normaliza el nombre de la provincia para consistencia.
   */
  normalizarProvincia(municipio) {
    return municipio.province || municipio.provincia || "—";
  },

  // ---------- Navegación ----------

  mostrarSeccion(id) {
    document.querySelectorAll(".section").forEach(s => s.classList.remove("active"));
    const sec = this.obtenerElemento("sec-" + id);
    if (sec) sec.classList.add("active");

    document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
    const btn = document.querySelector('.nav-btn[data-section="' + id + '"]');
    if (btn) btn.classList.add("active");
  },

  // ---------- Pantalla de batalla ----------

  limpiarPantallaBatalla() {
    if (window.BattleView) {
      window.BattleView.clear();
    } else {
      ["a", "b"].forEach(lado => {
        const nombre = this.obtenerElemento("nombre-" + lado);
        const vida = this.obtenerElemento("vida-texto-" + lado);
        if (nombre) nombre.textContent = "-";
        if (vida) vida.textContent = "— HP";
      });
    }

  },

  renderEstadisticasBatalla(contenedor, municipio) {
    const campos = [
      { clave: "population", etiqueta: `POB ${municipio.populationYear || ""}`.trim() },
      { clave: "surface", etiqueta: "SUP km²" },
      { clave: "sue", etiqueta: "SUE" },
      { clave: "bon", etiqueta: "BON" },
    ];

    contenedor.textContent = "";
    campos.forEach(campo => {
      const stat = document.createElement("div");
      stat.className = "stat";

      const valor = document.createElement("div");
      valor.className = "stat-valor";
      const dato = municipio[campo.clave];
      let valorFormateado = "-";
      if (dato !== undefined && dato !== null && dato !== "-") {
        if (campo.clave === "population") {
          valorFormateado = Number(dato).toLocaleString("es-ES");
        } else if (campo.clave === "surface") {
          valorFormateado = Number(dato).toLocaleString("es-ES", {
            maximumFractionDigits: 2,
          });
        } else {
          valorFormateado = campo.clave === "bon" ? "×" + dato : dato;
        }
      } else if (dato === "-") {
        valorFormateado = "-";
      }
      valor.textContent = valorFormateado;

      const etiqueta = document.createElement("div");
      etiqueta.className = "stat-nombre";
      etiqueta.textContent = campo.etiqueta;

      stat.appendChild(valor);
      stat.appendChild(etiqueta);
      contenedor.appendChild(stat);
    });
  },

  renderImagenMunicipio(contenedor, municipio) {
    if (!contenedor) return;

    contenedor.className = "municipio-imagen";
    contenedor.textContent = "";

    if (municipio && municipio.image) {
      const img = document.createElement("img");
      img.src = municipio.image;
      img.alt = municipio.name || "";
      img.loading = "eager";
      img.decoding = "async";
      img.onerror = () => {
        if (img.parentElement !== contenedor) return;
        contenedor.className = "municipio-imagen";
        contenedor.textContent = "";
        const ph = document.createElement("div");
        ph.className = "placeholder-img";
        ph.textContent = (municipio.name || "?").charAt(0).toUpperCase();
        contenedor.appendChild(ph);
      };
      contenedor.classList.add("escut");
      contenedor.appendChild(img);
      return;
    }

    const ph = document.createElement("div");
    ph.className = "placeholder-img";
    ph.textContent = ((municipio && municipio.name) || "?").charAt(0).toUpperCase();
    contenedor.appendChild(ph);
  },

  // ---------- Animación tipo slot / ruleta ----------
  /**
   * Anima el nombre y los datos de un municipio como una ruleta/slot antes de mostrar el resultado final.
   * Flujo secuencial:
   *   1. Nombre: gira rápido a lento (aprox. 2 segundos)
   *   2. SUE y BON: giran como ruleta lenta (aprox. 1.5 segundos)
   *   3. Fuerza: se anima de 0 al valor final (aprox. 1 segundo)
   *   POB y SUP se muestran fijos solo al finalizar (— durante la ruleta).
   *
   * Todos los valores definitivos (POB, SUP, SUE, BON, poder) provienen
   * exclusivamente de `municipioFinal`. La animación solo usa valores aleatorios
   * como efecto visual temporal durante el sorteo.
   *
   * @param {HTMLElement} elNombre - Elemento DOM donde se muestra el nombre
   * @param {HTMLElement} elUbicacion - Elemento DOM de la ubicación
   * @param {HTMLElement} elPoder - Elemento DOM del poder final
   * @param {HTMLElement} elStats - Elemento DOM de las estadísticas (POB, SUP, SUE, BON)
   * @param {HTMLElement} elImagen - Elemento donde se muestra el escudo durante la ruleta
   * @param {object} municipioFinal - Municipio que se mostrará al final (con todos los datos)
   * @param {Array} todosMunicipios - Municipios candidatos para mostrar durante la ruleta
   * @param {Function} onFinish - Callback cuando termina toda la animación (una sola vez)
   * @param {number} delayMs - Retraso adicional antes de finalizar (ms). B empieza junto a A pero termina más tarde.
   * @param {Function} onSound - Callback de sincronización de sonido para los pasos y cierres de cada ruleta.
   */
  animarSlotMunicipio(elNombre, elUbicacion, elPoder, elStats, elImagen, municipioFinal, todosMunicipios, onFinish, delayMs = 0, onSound = null) {
    // ========== PARÁMETROS DE NOMBRE (aprox. 2 segundos) ==========
    const nombreIteraciones = 20;
    const nombreIntervaloBase = 50;   // ms inicial (muy rápido)
    const nombreIntervaloMax = 400;   // ms final (lento)

    // ========== PARÁMETROS DE SUE/BON (aprox. 1.5 segundos) ==========
    const sueBonIteraciones = 15;
    const sueBonIntervaloBase = 80;   // ms inicial (rápido)
    const sueBonIntervaloMax = 350;   // ms final (lento)

    // ========== PARÁMETROS DE FUERZA (aprox. 1 segundo) ==========
    const fuerzaSteps = 12;
    const fuerzaIntervaloBase = 40;   // ms inicial (muy rápido)
    const fuerzaIntervaloMax = 250;   // ms final (lento)

    // Valores definitivos del municipio final (provenientes del motor de batalla)
    const basePob = Number(municipioFinal.population) || 0;
    const baseSup = Number(municipioFinal.surface) || 0;
    const baseSue = Number(municipioFinal.sue) || 0;
    const baseBon = Number(municipioFinal.bon) || 1.0;
    const poderFinal = Number(municipioFinal.poderFinal) || 0;
    const reducirMovimiento = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Lista de nombres para la ruleta visual
    const municipiosLista = todosMunicipios || [];

    // Estadísticas iniciales: todo oculto
    this.renderEstadisticasBatalla(elStats, {});

    let nombreIter = 0;
    let sueBonIter = 0;
    let fuerzaActual = 0;
    let nombreTimeout = null;
    let sueBonTimeout = null;
    let fuerzaTimeout = null;
    let nombreTerminado = false;
    let sueBonTerminado = false;
    let fuerzaTerminada = false;
    let finalizado = false; // Evitar ejecutar onFinish dos veces

    // Función para finalizar todo cuando todo haya terminado
    const finalizarTodo = () => {
      if (!nombreTerminado || !sueBonTerminado || !fuerzaTerminada) return;
      if (finalizado) return; // Garantizar que onFinish se ejecute una sola vez
      finalizado = true;

      // Mostrar datos definitivos del municipio final (valores reales de la batalla)
      elNombre.textContent = municipioFinal.name || "—";
      elUbicacion.textContent = municipioFinal.autonomousCommunity || municipioFinal.province || "—";
      this.renderImagenMunicipio(elImagen, municipioFinal);

      // Mostrar POB, SUP, SUE, BON fijos (definitivos del motor)
      this.renderEstadisticasBatalla(elStats, municipioFinal);

      // Mostrar poder final
      elPoder.textContent = poderFinal !== 0 ? poderFinal : "-";

      // Llamar onFinish con el delay adicional (para B: más tarde que A)
      if (onFinish) {
        if (delayMs > 0 && !reducirMovimiento) {
          setTimeout(() => onFinish(), delayMs);
        } else {
          onFinish();
        }
      }
    };

    if (reducirMovimiento) {
      nombreTerminado = true;
      sueBonTerminado = true;
      fuerzaTerminada = true;
      finalizarTodo();
      return;
    }

    // ========== PASO 1: NOMBRE (20 iteraciones, 50ms → 400ms, easing cuadrático) ==========
    const ejecutarNombre = () => {
      if (nombreIter >= nombreIteraciones) {
        nombreTerminado = true;
        elNombre.textContent = municipioFinal.name || "—";
        elUbicacion.textContent = municipioFinal.autonomousCommunity || municipioFinal.province || "—";
        this.renderImagenMunicipio(elImagen, municipioFinal);
        if (onSound) onSound("fijar", "municipios");
        ejecutarSueBon();
        return;
      }

      const progreso = nombreIter / nombreIteraciones;
      const progresoCuadratico = progreso * progreso;
      const intervaloActual = nombreIntervaloBase + progresoCuadratico * (nombreIntervaloMax - nombreIntervaloBase);

      const municipioAleatorio = municipiosLista[Math.floor(Math.random() * municipiosLista.length)];
      elNombre.textContent = (municipioAleatorio && municipioAleatorio.name) || "—";
      elUbicacion.textContent = "";
      elPoder.textContent = "-";
      this.renderImagenMunicipio(elImagen, municipioAleatorio);
      if (onSound) onSound("paso", "municipios", intervaloActual);

      nombreIter++;
      nombreTimeout = setTimeout(ejecutarNombre, intervaloActual);
    };

    // ========== PASO 2: SUE y BON (15 iteraciones, 80ms → 350ms, easing cuadrático) ==========
    const ejecutarSueBon = () => {
      if (sueBonIter >= sueBonIteraciones) {
        sueBonTerminado = true;
        this.renderEstadisticasBatalla(elStats, municipioFinal);
        if (onSound) onSound("fijar", "suerte-bonificacion");
        ejecutarFuerza();
        return;
      }

      const progreso = sueBonIter / sueBonIteraciones;
      const progresoCuadratico = progreso * progreso;
      const intervaloActual = sueBonIntervaloBase + progresoCuadratico * (sueBonIntervaloMax - sueBonIntervaloBase);

      const sueAleatorio = Math.round(Math.random() * 100);
      const bonAleatorio = [0.8, 0.9, 1.0, 1.1, 1.2, 1.5][Math.floor(Math.random() * 6)];

      UI.renderEstadisticasBatalla(elStats, {
        population: basePob,
        surface: baseSup,
        populationYear: municipioFinal.populationYear,
        sue: sueAleatorio,
        bon: bonAleatorio,
      });
      if (onSound) onSound("paso", "suerte-bonificacion", intervaloActual);

      sueBonIter++;
      sueBonTimeout = setTimeout(ejecutarSueBon, intervaloActual);
    };

    // ========== PASO 3: FUERZA (12 pasos, 40ms → 250ms, easing exponencial) ==========
    const ejecutarFuerza = () => {
      if (fuerzaActual >= fuerzaSteps) {
        fuerzaTerminada = true;
        finalizarTodo();
        return;
      }

      fuerzaActual++;
      const progresoFuerza = fuerzaActual / fuerzaSteps;
      const fuerzaIntervaloActual = fuerzaIntervaloBase + Math.pow(progresoFuerza, 2) * (fuerzaIntervaloMax - fuerzaIntervaloBase);
      const fuerzaMostrar = Math.round((poderFinal * fuerzaActual) / fuerzaSteps * 10) / 10;
      elPoder.textContent = fuerzaMostrar;

      fuerzaTimeout = setTimeout(ejecutarFuerza, fuerzaIntervaloActual);
    };

    // Iniciar paso 1: nombre
    nombreTimeout = setTimeout(ejecutarNombre, nombreIntervaloBase);
  },

  renderMunicipioCard(lado, municipio, estado) {
    const pref = lado === "A" ? "a" : "b";
    const card = this.obtenerElemento("card-" + pref);
    const nombre = this.obtenerElemento("nombre-" + pref);
    const ubicacion = this.obtenerElemento("ubicacion-" + pref);
    const imagen = this.obtenerElemento("imagen-" + pref);
    const poder = this.obtenerElemento("poder-" + pref);
    const stats = this.obtenerElemento("estadisticas-" + pref);
    const estadoEl = this.obtenerElemento("estado-" + pref);

    if (!card || !nombre || !ubicacion || !imagen || !poder || !stats || !estadoEl) return;

    // Reset clases
    card.classList.remove("winner", "loser");
    card.style.borderColor = "";
    card.style.boxShadow = "";

    nombre.textContent = municipio.name || "—";
    ubicacion.textContent = this.normalizarComunidad(municipio) || this.normalizarProvincia(municipio) || "—";

    // Poder final (puede venir como municipio.poder o municipio.poderFinal)
    const poderValor = municipio.poderFinal !== undefined ? municipio.poderFinal : municipio.poder;
    poder.textContent = poderValor !== undefined ? poderValor : "-";

    this.renderImagenMunicipio(imagen, municipio);

    this.renderEstadisticasBatalla(stats, municipio);

    // Estado visual (ganador/perdedor)
    // estado puede ser: 'ganador', 'perdedor', null (empate), undefined
    const estadoFinal = estado || null;
    estadoEl.className = "estado"; // reset base class
    estadoEl.style.color = "";
    estadoEl.style.textShadow = "";

    if (estadoFinal === "ganador") {
      estadoEl.textContent = "GANADOR";
      estadoEl.classList.add("ganador");
      card.classList.add("winner");
      card.classList.remove("loser");
    } else if (estadoFinal === "perdedor") {
      estadoEl.textContent = "PERDEDOR";
      estadoEl.classList.add("perdedor");
      card.classList.add("loser");
      card.classList.remove("winner");
    } else if (estadoFinal === "empate") {
      estadoEl.textContent = "EMPATE";
      estadoEl.classList.add("empate");
    } else {
      estadoEl.textContent = "";
      card.classList.remove("winner", "loser");
    }
  },

  // ---------- Clasificación ----------

  renderClasificacion(clasificacion, contenedorId, titulo) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;

    contenedor.innerHTML = "";

    if (!clasificacion || clasificacion.length === 0) {
      const vacío = this.crearElemento("p", {
        clase: "vacio",
        texto: "Sin datos.",
      });
      vacío.style.color = "var(--text-muted)";
      vacío.style.padding = "20px";
      contenedor.appendChild(vacío);
      return;
    }

    const tabla = this.crearElemento("table", { clase: "tabla" });

    const thead = document.createElement("thead");
    thead.innerHTML = `
      <tr>
        <th>#</th>
        <th>País</th>
        <th title="Puntos de liga">Puntos</th>
        <th title="Tiempo medio de victoria">Tiempo medio</th>
        <th>Continente</th>
        <th>PJ</th>
        <th>V</th>
        <th>E</th>
        <th>D</th>
        <th>Victorias %</th>
      </tr>
    `;
    tabla.appendChild(thead);

    const tbody = document.createElement("tbody");
    const fragmento = document.createDocumentFragment();

    clasificacion.forEach((m, i) => {
      const posClass = i === 0 ? "pos-1" : i === 1 ? "pos-2" : i === 2 ? "pos-3" : "";
      const tr = document.createElement("tr");
      tr.className = posClass;

      const tdPos = document.createElement("td");
      tdPos.innerHTML = "<strong>" + this.escapeHtml(m.posicion) + "</strong>";
      tr.appendChild(tdPos);

      const tdMun = document.createElement("td");
      tdMun.innerHTML = "<strong>" + this.escapeHtml(m.nombre) + "</strong>" +
        (m.provisional ? ' <span style="color:var(--text-muted);font-size:0.7rem;">(prov.)</span>' : "");
      tr.appendChild(tdMun);

      const tdPts = document.createElement("td");
      tdPts.innerHTML = "<strong>" + this.formatearNumero(m.puntos) + "</strong>";
      tr.appendChild(tdPts);
      tr.appendChild(this.crearElemento("td", {
        texto: this.formatearTiempo(m.tiempoMedioVictoria),
      }));

      tr.appendChild(this.crearElemento("td", { texto: this.normalizarProvincia(m) }));
      tr.appendChild(this.crearElemento("td", { texto: this.formatearNumero(m.partidosJugados) }));
      tr.appendChild(this.crearElemento("td", { texto: this.formatearNumero(m.victorias) }));
      tr.appendChild(this.crearElemento("td", { texto: this.formatearNumero(m.empates) }));
      tr.appendChild(this.crearElemento("td", { texto: this.formatearNumero(m.derrotas) }));

      const porcentajeVictorias = m.partidosJugados
        ? `${Math.round((m.victorias / m.partidosJugados) * 100)}%`
        : "—";
      tr.appendChild(this.crearElemento("td", { texto: porcentajeVictorias }));

      fragmento.appendChild(tr);
    });

    tbody.appendChild(fragmento);
    tabla.appendChild(tbody);
    contenedor.appendChild(tabla);
  },

  mostrarTransicionClasificacion(clasificacion, ganadorId, posicionAnterior) {
    const dialog = this.obtenerElemento("popup-clasificacion");
    const titulo = this.obtenerElemento("popup-clasificacion-titulo");
    const cambio = this.obtenerElemento("popup-clasificacion-cambio");
    const contenedor = this.obtenerElemento("popup-clasificacion-tabla");
    if (!dialog || !titulo || !cambio || !contenedor) return false;
    if (typeof dialog.showModal !== "function") {
      console.error("[UI] Este navegador no permite mostrar el popup de clasificación.");
      return false;
    }

    const ganador = ganadorId == null
      ? null
      : clasificacion.find(m => String(m.id) === String(ganadorId)) || null;
    const posicionNueva = ganador ? ganador.posicion : null;
    titulo.textContent = ganador
      ? `¡Victoria de ${ganador.nombre}!`
      : "Batalla finalizada";
    cambio.textContent = "";

    if (ganador && Number.isInteger(posicionAnterior) && Number.isInteger(posicionNueva)) {
      const movimiento = this.crearElemento("div", {
        clase: "clasificacion-popup__movimiento",
      });
      const puestoAnterior = this.crearElemento("span", {
        clase: "clasificacion-popup__puesto-anterior",
        texto: `#${this.formatearNumero(posicionAnterior)}`,
      });
      const flecha = this.crearElemento("span", {
        clase: "clasificacion-popup__flecha",
        texto: posicionAnterior === posicionNueva ? "→" : posicionAnterior > posicionNueva ? "↑" : "↓",
      });
      const puestoNuevo = this.crearElemento("span", {
        clase: "clasificacion-popup__puesto-nuevo",
        texto: `#${this.formatearNumero(posicionNueva)}`,
      });
      const diferencia = Math.abs(posicionAnterior - posicionNueva);
      const etiqueta = posicionAnterior > posicionNueva
        ? `Sube ${this.formatearNumero(diferencia)} ${diferencia === 1 ? "puesto" : "puestos"}`
        : posicionAnterior < posicionNueva
          ? `Baja ${this.formatearNumero(diferencia)} ${diferencia === 1 ? "puesto" : "puestos"}`
          : `Mantiene el puesto ${this.formatearNumero(posicionNueva)}`;

      movimiento.append(puestoAnterior, flecha, puestoNuevo);
      movimiento.appendChild(this.crearElemento("span", {
        clase: "clasificacion-popup__etiqueta-movimiento",
        texto: etiqueta,
      }));
      cambio.appendChild(movimiento);
    } else {
      cambio.textContent = "Clasificación de la competición tras esta batalla";
    }

    contenedor.textContent = "";
    const tabla = this.crearElemento("table", {
      clase: "clasificacion-popup__tabla",
      atributos: { "aria-label": "Top 10 de la clasificación y posición del país ganador" },
    });
    const thead = document.createElement("thead");
    thead.innerHTML = "<tr><th>#</th><th>País</th><th title=\"Tiempo medio de victoria\">Tiempo</th><th>Pts</th></tr>";
    tabla.appendChild(thead);

    const filas = clasificacion.slice(0, 10);
    if (ganador && !filas.some(m => String(m.id) === String(ganador.id))) {
      filas.push(ganador);
    }
    const tbody = document.createElement("tbody");
    filas.forEach((municipio, indice) => {
      const esGanador = ganador && String(municipio.id) === String(ganador.id);
      const fila = this.crearElemento("tr", {
        clase: esGanador ? "clasificacion-popup__fila-ganador" : "",
      });
      fila.style.setProperty("--fila-index", String(indice));

      const celdaPuesto = document.createElement("td");
      celdaPuesto.appendChild(this.crearElemento("span", {
        clase: "clasificacion-popup__puesto",
        texto: `#${this.formatearNumero(municipio.posicion)}`,
      }));
      fila.appendChild(celdaPuesto);
      const celdaNombre = document.createElement("td");
      const nombre = this.crearElemento("span", {
        clase: "clasificacion-popup__municipio",
        texto: municipio.nombre,
      });
      nombre.title = municipio.nombre;
      celdaNombre.appendChild(nombre);
      fila.appendChild(celdaNombre);
      fila.appendChild(this.crearElemento("td", {
        texto: this.formatearTiempo(municipio.tiempoMedioVictoria),
      }));
      fila.appendChild(this.crearElemento("td", {
        texto: this.formatearNumero(municipio.puntos),
      }));
      tbody.appendChild(fila);
    });
    tabla.appendChild(tbody);
    contenedor.appendChild(tabla);

    if (!dialog.open) dialog.showModal();
    titulo.focus({ preventScroll: true });
    contenedor.scrollTop = 0;
    return true;
  },

  // ---------- Filtros territoriales ----------

  renderFiltrosTerritoriales(municipios) {
    const selComunidad = this.obtenerElemento("filtro-comunidad");
    const selProvincia = this.obtenerElemento("filtro-provincia");
    if (!selComunidad || !selProvincia) return;

    // Guardar selección actual
    const selComunidadActual = selComunidad.value;
    const selProvinciaActual = selProvincia.value;

    // Comunidades: únicas, ordenadas alfabéticamente
    const comunidades = [...new Set((municipios || []).map(m => this.normalizarComunidad(m)))]
      .filter(c => c && c !== "—")
      .sort((a, b) => a.localeCompare(b));

    // Provincias: únicas, ordenadas alfabéticamente
    const provincias = [...new Set((municipios || []).map(m => this.normalizarProvincia(m)))]
      .filter(p => p && p !== "—")
      .sort((a, b) => a.localeCompare(b));

    selComunidad.innerHTML = '<option value="todos">Todas las regiones</option>';
    comunidades.forEach(c => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = c;
      if (c === selComunidadActual) opt.selected = true;
      selComunidad.appendChild(opt);
    });

    selProvincia.innerHTML = '<option value="todos">Todos los continentes</option>';
    provincias.forEach(p => {
      const opt = document.createElement("option");
      opt.value = p;
      opt.textContent = p;
      if (p === selProvinciaActual) opt.selected = true;
      selProvincia.appendChild(opt);
    });
  },

  // ---------- Lista de municipios ----------

  renderListaMunicipios(municipios, contenedorId, filtroNombre, filtroComunidad, filtroProvincia) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;

    contenedor.innerHTML = "";

    const lista = (municipios || []).filter(m => {
      const coincideNombre = !filtroNombre ||
        (m.nombre || "").toLowerCase().includes(filtroNombre.toLowerCase());
      const coincideComunidad = !filtroComunidad || filtroComunidad === "todos" ||
        this.normalizarComunidad(m) === filtroComunidad;
      const coincideProvincia = !filtroProvincia || filtroProvincia === "todos" ||
        this.normalizarProvincia(m) === filtroProvincia;
      return coincideNombre && coincideComunidad && coincideProvincia;
    });

    lista.sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));

    if (lista.length === 0) {
      const vacío = this.crearElemento("p", {
        texto: "No se han encontrado países.",
      });
      vacío.style.color = "var(--text-muted)";
      vacío.style.padding = "20px";
      contenedor.appendChild(vacío);
      return;
    }

    const fragmento = document.createDocumentFragment();

    lista.forEach(m => {
      const item = document.createElement("div");
      item.className = "municipio-item";

      const info = document.createElement("div");
      info.className = "municipio-info";

      const nombreM = document.createElement("div");
      nombreM.className = "nombre-m";
      nombreM.textContent = m.nombre || "—";
      info.appendChild(nombreM);

      const ubicacionM = document.createElement("div");
      ubicacionM.className = "ubicacion-m";
      ubicacionM.textContent = this.normalizarComunidad(m) || this.normalizarProvincia(m) || "—";
      info.appendChild(ubicacionM);

      item.appendChild(info);

      const chip = document.createElement("div");
      chip.className = "poder-chip";
      if (m.poblacion !== undefined && m.poblacion !== null) {
        chip.textContent = `${this.formatearNumero(m.poblacion)} hab.`;
      } else {
        chip.textContent = this.formatearNumero(m.puntos !== undefined ? m.puntos : "—");
      }
      item.appendChild(chip);

      fragmento.appendChild(item);
    });

    contenedor.appendChild(fragmento);
  },

  // ---------- Campeonato ----------

  ETIQUETAS_CAMPEONATO: {
    clasificacion: "QUALIFIED",
    preliminar: "PRELIMINARY ROUND",
    repesca: "REPECHAGE BATTLE",
    ronda64: "ROUND OF 64",
  },

  crearEtiquetaCampeonato(texto, tipo = "") {
    return this.crearElemento("span", {
      clase: `campeonato-etiqueta${tipo ? ` campeonato-etiqueta--${tipo}` : ""}`,
      texto,
    });
  },

  crearPaisCampeonato(id, paisPorId, opciones = {}) {
    const pais = (paisPorId && paisPorId(id)) || {
      id,
      name: String(id),
      province: "",
      autonomousCommunity: "",
      image: "",
    };
    const chip = document.createElement("span");
    chip.className = `campeonato-pais${opciones.clase ? ` ${opciones.clase}` : ""}`;

    if (opciones.posicion != null) {
      const posicion = document.createElement("span");
      posicion.className = "campeonato-pais__posicion";
      posicion.textContent = String(opciones.posicion);
      chip.appendChild(posicion);
    }

    const bandera = document.createElement("span");
    bandera.className = "campeonato-pais__bandera";
    if (pais.image) {
      const img = document.createElement("img");
      img.src = pais.image;
      img.alt = "";
      img.loading = "lazy";
      bandera.appendChild(img);
    } else {
      bandera.textContent = (pais.name || "?").charAt(0).toUpperCase();
    }
    chip.appendChild(bandera);

    const nombre = document.createElement("span");
    nombre.className = "campeonato-pais__nombre";
    nombre.textContent = pais.name || String(id);
    chip.appendChild(nombre);

    if (opciones.etiqueta) {
      chip.appendChild(this.crearEtiquetaCampeonato(opciones.etiqueta, opciones.tipoEtiqueta || ""));
    }

    return chip;
  },

  mostrarCampeonatoTab(tab) {
    document.querySelectorAll("[data-campeonato-tab]").forEach(boton => {
      const activo = boton.dataset.campeonatoTab === tab;
      boton.classList.toggle("active", activo);
      boton.setAttribute("aria-selected", String(activo));
    });
    document.querySelectorAll("[data-campeonato-panel]").forEach(panel => {
      panel.classList.toggle("active", panel.dataset.campeonatoPanel === tab);
    });
  },

  renderEstadisticasCampeonato(campeonato, estado, contenedorId) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;
    contenedor.innerHTML = "";

    const resumen = window.Campeonato.resumen(campeonato);
    const duraciones = (estado.historial || [])
      .map(item => Number(item.duracion))
      .filter(valor => Number.isFinite(valor) && valor >= 0);
    const duracionMedia = duraciones.length
      ? duraciones.reduce((total, valor) => total + valor, 0) / duraciones.length
      : null;

    const tarjetas = [
      { label: "Países", valor: campeonato.totalPaises },
      { label: "Batallas disputadas", valor: estado.partidosTotales || 0 },
      { label: "Clasificación", valor: `${resumen.batallasClasificacionCompletadas}/${resumen.batallasClasificacion}` },
      { label: "Directos a 64", valor: resumen.directosClasificacion },
      { label: "Preliminares", valor: `${resumen.enfrentamientosPreliminaresCompletados}/${resumen.enfrentamientosPreliminares || 13}` },
      { label: "Directos preliminar", valor: resumen.directosPreliminar },
      { label: "Repesca", valor: resumen.repescaCompletada ? "Completada" : "Pendiente" },
      { label: "Ronda de 64", valor: `${resumen.ronda64}/64` },
      { label: "Duración media", valor: duracionMedia == null ? "—" : this.formatearTiempo(duracionMedia) },
    ];

    tarjetas.forEach(tarjeta => {
      const card = this.crearElemento("div", { clase: "stat-card" });
      card.appendChild(this.crearElemento("div", { clase: "valor", texto: tarjeta.valor }));
      card.appendChild(this.crearElemento("div", { clase: "label", texto: tarjeta.label }));
      contenedor.appendChild(card);
    });
  },

  renderCampeonatoResumen(campeonato, contenedorId) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;
    contenedor.innerHTML = "";

    const resumen = window.Campeonato.resumen(campeonato);
    const tarjetas = [
      { valor: campeonato.totalPaises, label: "Países" },
      { valor: resumen.grupos, label: "Grupos" },
      { valor: `${resumen.batallasClasificacionCompletadas}/${resumen.batallasClasificacion}`, label: "Batallas clasificación" },
      { valor: resumen.directosClasificacion, label: "Directos a 64" },
      { valor: `${resumen.enfrentamientosPreliminaresCompletados}/${resumen.enfrentamientosPreliminares || 13}`, label: "Preliminares" },
      { valor: resumen.directosPreliminar, label: "Directos preliminar" },
      { valor: resumen.repescaCompletada ? "Sí" : "No", label: "Repesca" },
      { valor: resumen.ronda64, label: "Ronda de 64" },
    ];

    tarjetas.forEach(tarjeta => {
      const card = this.crearElemento("div", { clase: "campeonato-resumen__card" });
      card.appendChild(this.crearElemento("span", { clase: "campeonato-resumen__valor", texto: tarjeta.valor }));
      card.appendChild(this.crearElemento("span", { clase: "campeonato-resumen__label", texto: tarjeta.label }));
      contenedor.appendChild(card);
    });
  },

  renderCampeonatoGrupos(campeonato, contenedorId, paisPorId) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;
    contenedor.innerHTML = "";

    const grid = this.crearElemento("div", { clase: "campeonato-grupos" });

    campeonato.grupos.forEach(grupo => {
      const card = this.crearElemento("article", { clase: "campeonato-grupo" });
      const cabecera = this.crearElemento("header", { clase: "campeonato-grupo__cabecera" });
      cabecera.appendChild(this.crearElemento("h2", {
        texto: `GRUPO ${window.Campeonato.letraGrupo(grupo.id)}`,
      }));
      cabecera.appendChild(this.crearElemento("span", {
        clase: "campeonato-grupo__meta",
        texto: `${grupo.participantes.length} países · 2 batallas`,
      }));
      card.appendChild(cabecera);

      grupo.batallas.forEach(batalla => {
        const bloque = this.crearElemento("section", { clase: "campeonato-batalla" });
        const titulo = this.crearElemento("div", { clase: "campeonato-batalla__titulo" });
        titulo.appendChild(this.crearElemento("strong", {
          texto: `Batalla ${batalla.numero} · ${batalla.participantes.length} países`,
        }));
        titulo.appendChild(this.crearEtiquetaCampeonato(
          batalla.estado === "completada" ? "COMPLETADA" : "PENDIENTE",
          batalla.estado === "completada" ? "ok" : "pendiente"
        ));
        bloque.appendChild(titulo);

        const participantes = this.crearElemento("div", { clase: "campeonato-batalla__participantes" });
        batalla.participantes.forEach(id => {
          participantes.appendChild(this.crearPaisCampeonato(id, paisPorId, { clase: "campeonato-pais--mini" }));
        });
        bloque.appendChild(participantes);

        if (batalla.resultado) {
          const podio = this.crearElemento("div", { clase: "campeonato-podio" });
          const filas = [
            { id: batalla.resultado.ganador, etiqueta: "QUALIFIED", tipo: "ok", texto: "1º · Ganador" },
            { id: batalla.resultado.segundo, etiqueta: "QUALIFIED", tipo: "ok", texto: "2º · Penúltimo eliminado" },
            { id: batalla.resultado.tercero, etiqueta: "PRELIMINARY ROUND", tipo: "preliminar", texto: "3º · Antepenúltimo eliminado" },
          ];
          filas.forEach(fila => {
            const item = this.crearElemento("div", { clase: "campeonato-podio__fila" });
            item.appendChild(this.crearElemento("span", { clase: "campeonato-podio__puesto", texto: fila.texto }));
            item.appendChild(this.crearPaisCampeonato(fila.id, paisPorId, {
              etiqueta: fila.etiqueta,
              tipoEtiqueta: fila.tipo,
            }));
            podio.appendChild(item);
          });
          bloque.appendChild(podio);

          const orden = batalla.resultado.clasificacion
            .map((id, indice) => `${indice + 1}. ${(paisPorId(id) || {}).name || id}`)
            .join(" · ");
          bloque.appendChild(this.crearElemento("p", {
            clase: "campeonato-batalla__orden",
            texto: `Orden de clasificación: ${orden}`,
          }));
          bloque.appendChild(this.crearElemento("p", {
            clase: "campeonato-batalla__tiempo",
            texto: `Duración: ${this.formatearTiempo(batalla.resultado.duracion)}`,
          }));
        } else {
          bloque.appendChild(this.crearElemento("p", {
            clase: "campeonato-batalla__pendiente",
            texto: "Pulsa ▶ para disputar esta batalla.",
          }));
        }

        card.appendChild(bloque);
      });

      grid.appendChild(card);
    });

    contenedor.appendChild(grid);
  },

  renderCampeonatoPreliminar(campeonato, contenedorId, paisPorId) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;
    contenedor.innerHTML = "";

    const preliminar = campeonato.preliminar;
    if (preliminar.enfrentamientos.length === 0) {
      contenedor.appendChild(this.crearElemento("p", {
        clase: "campeonato-vacio",
        texto: "La preliminar se genera al completar las 26 batallas de clasificación. Los 26 terceros clasificados disputarán 13 duelos.",
      }));
      return;
    }

    contenedor.appendChild(this.crearElemento("h2", {
      clase: "campeonato-subtitulo",
      texto: "PRELIMINARY ROUND · 26 países, 13 duelos",
    }));

    const lista = this.crearElemento("div", { clase: "campeonato-duelos" });
    preliminar.enfrentamientos.forEach(enfrentamiento => {
      const card = this.crearElemento("article", { clase: "campeonato-duelo" });
      const cabecera = this.crearElemento("div", { clase: "campeonato-duelo__cabecera" });
      cabecera.appendChild(this.crearElemento("strong", { texto: enfrentamiento.id }));
      cabecera.appendChild(this.crearEtiquetaCampeonato(
        enfrentamiento.estado === "completada" ? "PRELIMINARY ROUND" : "PENDIENTE",
        enfrentamiento.estado === "completada" ? "preliminar" : "pendiente"
      ));
      card.appendChild(cabecera);

      const paises = this.crearElemento("div", { clase: "campeonato-duelo__paises" });
      paises.appendChild(this.crearPaisCampeonato(enfrentamiento.paisA, paisPorId, {
        etiqueta: enfrentamiento.resultado && enfrentamiento.resultado.ganador === enfrentamiento.paisA ? "QUALIFIED" : "",
        tipoEtiqueta: "ok",
      }));
      paises.appendChild(this.crearElemento("span", { clase: "campeonato-duelo__vs", texto: "VS" }));
      paises.appendChild(this.crearPaisCampeonato(enfrentamiento.paisB, paisPorId, {
        etiqueta: enfrentamiento.resultado && enfrentamiento.resultado.ganador === enfrentamiento.paisB ? "QUALIFIED" : "",
        tipoEtiqueta: "ok",
      }));
      card.appendChild(paises);

      if (enfrentamiento.resultado) {
        const ganador = (paisPorId(enfrentamiento.resultado.ganador) || {}).name || enfrentamiento.resultado.ganador;
        card.appendChild(this.crearElemento("p", {
          clase: "campeonato-duelo__resultado",
          texto: `Gana ${ganador} · ${this.formatearTiempo(enfrentamiento.resultado.duracion)}`,
        }));
      }
      lista.appendChild(card);
    });
    contenedor.appendChild(lista);

    if (preliminar.ranking.length > 0) {
      contenedor.appendChild(this.crearElemento("h2", {
        clase: "campeonato-subtitulo",
        texto: "Ranking de tiempos · 11 directos y 2 a repesca",
      }));
      const tabla = this.crearElemento("table", { clase: "tabla campeonato-ranking" });
      const thead = document.createElement("thead");
      thead.innerHTML = "<tr><th>#</th><th>País</th><th>Tiempo</th><th>Estado</th></tr>";
      tabla.appendChild(thead);
      const tbody = document.createElement("tbody");
      preliminar.ranking.forEach(item => {
        const fila = document.createElement("tr");
        if (item.posicion <= 11) fila.className = "pos-1";
        fila.appendChild(this.crearElemento("td", { texto: item.posicion }));
        const celdaPais = document.createElement("td");
        celdaPais.appendChild(this.crearPaisCampeonato(item.id, paisPorId));
        fila.appendChild(celdaPais);
        fila.appendChild(this.crearElemento("td", { clase: "campeonato-tiempo", texto: this.formatearTiempo(item.tiempo) }));
        const celdaEstado = document.createElement("td");
        celdaEstado.appendChild(this.crearEtiquetaCampeonato(
          item.posicion <= 11 ? "QUALIFIED" : "REPECHAGE BATTLE",
          item.posicion <= 11 ? "ok" : "repesca"
        ));
        fila.appendChild(celdaEstado);
        tbody.appendChild(fila);
      });
      tabla.appendChild(tbody);
      contenedor.appendChild(tabla);
    }
  },

  renderCampeonatoRepesca(campeonato, contenedorId, paisPorId) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;
    contenedor.innerHTML = "";

    const repesca = campeonato.preliminar.repesca;
    if (!repesca.paisA || !repesca.paisB) {
      contenedor.appendChild(this.crearElemento("p", {
        clase: "campeonato-vacio",
        texto: "La repesca se genera cuando terminan los 13 duelos preliminares. Los 2 países con mayor tiempo de victoria disputan la última plaza.",
      }));
      return;
    }

    const card = this.crearElemento("article", { clase: "campeonato-repesca-card" });
    card.appendChild(this.crearEtiquetaCampeonato("REPECHAGE BATTLE", "repesca"));
    const paises = this.crearElemento("div", { clase: "campeonato-duelo__paises" });
    paises.appendChild(this.crearPaisCampeonato(repesca.paisA, paisPorId));
    paises.appendChild(this.crearElemento("span", { clase: "campeonato-duelo__vs", texto: "VS" }));
    paises.appendChild(this.crearPaisCampeonato(repesca.paisB, paisPorId));
    card.appendChild(paises);

    if (repesca.resultado) {
      const ganador = (paisPorId(repesca.resultado.ganador) || {}).name || repesca.resultado.ganador;
      card.appendChild(this.crearElemento("p", {
        clase: "campeonato-duelo__resultado",
        texto: `Gana ${ganador} · ${this.formatearTiempo(repesca.resultado.duracion)} · última plaza QUALIFIED`,
      }));
    } else {
      card.appendChild(this.crearElemento("p", {
        clase: "campeonato-batalla__pendiente",
        texto: "Pulsa ▶ para disputar la repesca.",
      }));
    }
    contenedor.appendChild(card);
  },

  renderCampeonatoRonda64(campeonato, contenedorId, paisPorId) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;
    contenedor.innerHTML = "";

    const ronda = campeonato.ronda64;
    if (!ronda.clasificados || ronda.clasificados.length === 0) {
      contenedor.appendChild(this.crearElemento("p", {
        clase: "campeonato-vacio",
        texto: "Round of 64 qualifiers are placed after the repechage: 52 group qualifiers + 11 preliminary winners + 1 repechage winner.",
      }));
    } else {
      contenedor.appendChild(this.crearElemento("h2", {
        clase: "campeonato-subtitulo",
        texto: `ROUND OF 64 · ${ronda.clasificados.length} countries`,
      }));

      const secciones = [
        { titulo: "52 GROUP QUALIFIERS", ids: ronda.directosClasificacion },
        { titulo: "11 PRELIMINARY WINNERS", ids: ronda.directosPreliminar },
        { titulo: "REPECHAGE WINNER", ids: [ronda.repescaGanador] },
      ];

      secciones.forEach(seccion => {
        const bloque = this.crearElemento("section", { clase: "campeonato-ronda64__bloque" });
        bloque.appendChild(this.crearElemento("h3", { clase: "campeonato-ronda64__titulo", texto: seccion.titulo }));
        const grid = this.crearElemento("div", { clase: "campeonato-ronda64__grid" });
        seccion.ids.filter(Boolean).forEach(id => {
          grid.appendChild(this.crearPaisCampeonato(id, paisPorId, {
            etiqueta: "QUALIFIED",
            tipoEtiqueta: "ok",
          }));
        });
        bloque.appendChild(grid);
        contenedor.appendChild(bloque);
      });
    }
  },

  renderCampeonatoBracket(campeonato, contenedorId, paisPorId) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;

    const bracket = campeonato && campeonato.bracket;
    if (!bracket || !Array.isArray(bracket.rondas)) {
      contenedor.appendChild(this.crearElemento("p", {
        clase: "campeonato-vacio",
        texto: "The knockout bracket will appear here.",
      }));
      return;
    }

    contenedor.appendChild(this.crearElemento("h2", {
      clase: "campeonato-subtitulo",
      texto: "KNOCKOUT BRACKET",
    }));
    const arbol = this.crearElemento("div", {
      clase: "campeonato-bracket",
      atributos: { "aria-label": "Knockout bracket" },
    });

    bracket.rondas.forEach(ronda => {
      const columna = this.crearElemento("section", { clase: "campeonato-bracket__ronda" });
      columna.appendChild(this.crearElemento("h3", {
        clase: "campeonato-bracket__titulo",
        texto: ronda.nombre,
      }));

      ronda.partidos.forEach(partido => {
        const tarjeta = this.crearElemento("article", {
          clase: "campeonato-bracket__partido",
          atributos: { "data-partido-id": partido.id },
        });
        tarjeta.appendChild(this.crearElemento("h4", {
          clase: "campeonato-bracket__partido-titulo",
          texto: partido.id,
        }));

        ["a", "b"].forEach(lado => {
          const id = partido[lado];
          const ganador = partido.resultado &&
            String(partido.resultado.ganador) === String(id);
          const perdedor = partido.resultado &&
            String(partido.resultado.perdedor) === String(id);
          const fila = this.crearElemento("div", {
            clase: `campeonato-bracket__lado${ganador ? " campeonato-bracket__lado--ganador" : ""}${perdedor ? " campeonato-bracket__lado--perdedor" : ""}`,
          });
          if (id) {
            const ficha = this.crearPaisCampeonato(id, paisPorId, {
              clase: "campeonato-bracket__pais",
              etiqueta: ganador ? "WINNER" : perdedor ? "LOSER" : "",
              tipoEtiqueta: ganador ? "ok" : perdedor ? "repesca" : "",
            });
            ficha.setAttribute("data-pais-id", String(id));
            fila.appendChild(ficha);
          } else {
            fila.appendChild(this.crearElemento("span", {
              clase: "campeonato-bracket__pendiente",
              texto: "TBD",
              atributos: { "data-pais-id": "" },
            }));
          }
          tarjeta.appendChild(fila);
        });
        columna.appendChild(tarjeta);
      });
      arbol.appendChild(columna);
    });
    contenedor.appendChild(arbol);
  },

  mostrarPopupInsercionBracket(datos) {
    if (!datos) return false;
    const paises = Array.isArray(datos.paises) ? datos.paises : [];
    const terceros = Array.isArray(datos.terceros) ? datos.terceros : [];
    if (paises.length === 0 && terceros.length === 0) return false;
    let dialog = document.getElementById("popup-insercion-bracket");
    if (!dialog) {
      dialog = this.crearElemento("dialog", {
        clase: "bracket-popup",
        atributos: {
          id: "popup-insercion-bracket",
          "aria-labelledby": "popup-insercion-bracket-titulo",
        },
      });
      const contenido = this.crearElemento("div", { clase: "bracket-popup__contenido" });
      contenido.appendChild(this.crearElemento("p", {
        clase: "bracket-popup__eyebrow",
        texto: "KNOCKOUT UPDATE",
      }));
      contenido.appendChild(this.crearElemento("h2", {
        texto: "Added to bracket",
        atributos: { id: "popup-insercion-bracket-titulo", tabindex: "-1" },
      }));
      contenido.appendChild(this.crearElemento("p", {
        clase: "bracket-popup__resumen",
        atributos: { id: "popup-insercion-bracket-resumen" },
      }));
      contenido.appendChild(this.crearElemento("ul", {
        clase: "bracket-popup__lista",
        atributos: { id: "popup-insercion-bracket-lista" },
      }));
      const cerrar = this.crearElemento("button", {
        clase: "bracket-popup__cerrar",
        texto: "Continue",
        atributos: { type: "button" },
      });
      cerrar.addEventListener("click", () => dialog.close());
      contenido.appendChild(cerrar);
      dialog.appendChild(contenido);
      document.body.appendChild(dialog);
    }
    if (typeof dialog.showModal !== "function") {
      console.error("[UI] This browser cannot display the bracket dialog.");
      return false;
    }

    const titulo = dialog.querySelector("#popup-insercion-bracket-titulo");
    const resumen = dialog.querySelector("#popup-insercion-bracket-resumen");
    const lista = dialog.querySelector("#popup-insercion-bracket-lista");
    const contenido = dialog.querySelector(".bracket-popup__contenido");
    const reducirMovimiento = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    titulo.textContent = "Added to bracket";
    resumen.textContent = paises.length === 1
      ? "A new country has claimed its place."
      : `${paises.length} countries have claimed their places.`;
    resumen.hidden = paises.length === 0;
    lista.hidden = paises.length === 0;
    lista.textContent = "";
    const seccionAnterior = contenido.querySelector(".bracket-popup__seccion-eliminacion");
    if (seccionAnterior) seccionAnterior.remove();

    paises.forEach(pais => {
      const item = this.crearElemento("li", { clase: "bracket-popup__item" });
      const destino = pais.destino || {};
      const ronda = destino.ronda || datos.ronda || "";
      const partidoId = destino.partidoId || datos.partidoId || "";
      const lado = destino.lado || datos.lado || "";
      const rival = pais.rivalId && typeof datos.paisPorId === "function"
        ? datos.paisPorId(pais.rivalId)
        : null;
      const rivalNombre = rival ? rival.name : "TBD";
      const rivalImage = rival ? rival.image : "";
      const partidoLabel = partidoId.replace(/^([A-Z0-9]+)-(\d+)$/, "$1 · Match $2");
      item.appendChild(this.crearElemento("p", {
        clase: "bracket-popup__destino",
        texto: [ronda, partidoLabel, lado ? `SIDE ${lado}` : ""].filter(Boolean).join(" · "),
      }));

      const crearFichaPopup = (id, nombre, image, posicion, clase, animada) => {
        const ficha = this.crearElemento("div", {
          clase: `bracket-ficha ${clase}${animada && datos.esAnimado && !reducirMovimiento ? " bracket-ficha--animada" : ""}`,
          atributos: { "data-pais-id": id ? String(id) : "" },
        });
        if (image) {
          ficha.appendChild(this.crearElemento("img", {
            atributos: { src: image, alt: "", loading: "lazy" },
          }));
        } else {
          ficha.appendChild(this.crearElemento("span", {
            clase: "bracket-ficha__bandera-fallback",
            texto: String(nombre || id || "?").charAt(0).toUpperCase(),
            atributos: { "aria-hidden": "true" },
          }));
        }
        ficha.appendChild(this.crearElemento("span", {
          clase: "bracket-ficha__nombre",
          texto: nombre || String(id || "TBD"),
        }));
        ficha.appendChild(this.crearElemento("span", {
          clase: "bracket-ficha__posicion",
          texto: posicion,
        }));
        return ficha;
      };

      const par = this.crearElemento("div", { clase: "bracket-popup__par" });
      const fichaInsertada = crearFichaPopup(
        pais.id,
        pais.nombre,
        pais.image,
        pais.posicion || "WINNER",
        "bracket-ficha--insertada",
        true
      );
      const fichaRival = crearFichaPopup(
        rival && (rival.id || pais.rivalId),
        rivalNombre,
        rivalImage,
        rival ? "RIVAL" : "TBD",
        "bracket-ficha--rival",
        false
      );
      const versus = this.crearElemento("span", {
        clase: "bracket-popup__vs",
        texto: "VS",
      });
      if (lado === "B") {
        par.append(fichaRival, versus, fichaInsertada);
      } else {
        par.append(fichaInsertada, versus, fichaRival);
      }
      item.appendChild(par);
      lista.appendChild(item);
    });

    if (terceros.length > 0) {
      const seccionEliminacion = this.crearElemento("div", {
        clase: "bracket-popup__seccion-eliminacion",
      });
      seccionEliminacion.appendChild(this.crearElemento("p", {
        clase: "bracket-popup__eyebrow",
        texto: "ELIMINATION ROUND",
      }));
      seccionEliminacion.appendChild(this.crearElemento("h2", {
        texto: "Added to elimination round",
        clase: "bracket-popup__titulo-eliminacion",
      }));
      const listaEliminacion = this.crearElemento("ul", {
        clase: "bracket-popup__lista",
        atributos: { id: "popup-insercion-bracket-lista-eliminacion" },
      });
      terceros.forEach(tercero => {
        const item = this.crearElemento("li", { clase: "bracket-popup__item" });
        const ficha = this.crearElemento("div", {
          clase: `bracket-ficha bracket-ficha--tercero${datos.esAnimado && !reducirMovimiento ? " bracket-ficha--animada" : ""}`,
          atributos: { "data-pais-id": String(tercero.id) },
        });
        if (tercero.image) {
          ficha.appendChild(this.crearElemento("img", {
            atributos: { src: tercero.image, alt: "", loading: "lazy" },
          }));
        } else {
          ficha.appendChild(this.crearElemento("span", {
            clase: "bracket-ficha__bandera-fallback",
            texto: String(tercero.nombre || tercero.id).charAt(0).toUpperCase(),
            atributos: { "aria-hidden": "true" },
          }));
        }
        ficha.appendChild(this.crearElemento("span", {
          clase: "bracket-ficha__nombre",
          texto: tercero.nombre || String(tercero.id),
        }));
        ficha.appendChild(this.crearElemento("span", {
          clase: "bracket-ficha__posicion",
          texto: tercero.posicion || "3RD · ELIMINATION ROUND",
        }));
        item.appendChild(ficha);
        listaEliminacion.appendChild(item);
      });
      seccionEliminacion.appendChild(listaEliminacion);
      contenido.insertBefore(
        seccionEliminacion,
        dialog.querySelector(".bracket-popup__cerrar")
      );
    }

    if (!dialog.open) dialog.showModal();
    titulo.focus({ preventScroll: true });
    return true;
  },

  // ---------- Historial ----------

  renderHistorial(historial, contenedorId) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;

    contenedor.innerHTML = "";

    if (!historial || historial.length === 0) {
      const vacío = this.crearElemento("p", {
        texto: "Aún no hay batallas registradas.",
      });
      vacío.style.color = "var(--text-muted)";
      vacío.style.padding = "20px";
      contenedor.appendChild(vacío);
      return;
    }

    const etiquetas = this.ETIQUETAS_CAMPEONATO;
    const fragmento = document.createDocumentFragment();

    [...historial].reverse().forEach(b => {
      const item = document.createElement("div");
      item.className = "historial-item";

      const info = document.createElement("div");
      info.className = "historial-info";

      const lineaNombres = document.createElement("div");
      const nombres = Array.isArray(b.nombres) && b.nombres.length > 0
        ? b.nombres
        : [b.municipioA ? b.municipioA.nombre : "—", b.municipioB ? b.municipioB.nombre : "—"];
      const ids = Array.isArray(b.participantes) ? b.participantes : null;
      const ganadorId = ids
        ? b.ganador
        : b.ganador === "A"
          ? b.municipioA && b.municipioA.id
          : b.ganador === "B"
            ? b.municipioB && b.municipioB.id
            : null;

      nombres.forEach((nombre, indice) => {
        if (indice > 0) {
          const separador = document.createElement("span");
          separador.textContent = " — ";
          separador.style.color = "var(--text-muted)";
          lineaNombres.appendChild(separador);
        }
        const span = document.createElement("span");
        span.textContent = nombre || "—";
        if (ids) {
          if (String(ids[indice]) === String(ganadorId)) span.className = "ganador-n";
        } else if (
          (b.ganador === "A" && indice === 0) ||
          (b.ganador === "B" && indice === 1)
        ) {
          span.className = "ganador-n";
        }
        lineaNombres.appendChild(span);
      });

      info.appendChild(lineaNombres);

      let fechaTexto = "—";
      try {
        const fechaObj = new Date(b.fecha || b.semilla);
        if (!isNaN(fechaObj.getTime())) {
          fechaTexto = fechaObj.toLocaleString("es-ES");
        }
      } catch (e) {
        // Fecha inválida, mantener "—"
      }

      const lineaMeta = document.createElement("div");
      lineaMeta.style.fontSize = "0.75rem";
      lineaMeta.style.color = "var(--text-muted)";
      lineaMeta.style.marginTop = "4px";
      lineaMeta.textContent = [b.descripcion || b.fase, fechaTexto].filter(Boolean).join(" • ");

      if (Number.isFinite(b.duracion)) {
        lineaMeta.appendChild(document.createTextNode(` • ${this.formatearTiempo(b.duracion)}`));
      }

      info.appendChild(lineaMeta);
      item.appendChild(info);

      if (b.etiqueta) {
        const etiqueta = this.crearEtiquetaCampeonato(
          b.etiqueta,
          b.fase === "preliminar" ? "preliminar" : b.fase === "repesca" ? "repesca" : "ok"
        );
        item.appendChild(etiqueta);
      } else if (b.episodio) {
        const episodioDiv = document.createElement("div");
        episodioDiv.style.fontSize = "0.8rem";
        episodioDiv.style.color = "var(--text-muted)";
        episodioDiv.textContent = "Episodio " + b.episodio;
        item.appendChild(episodioDiv);
      }

      fragmento.appendChild(item);
    });

    contenedor.appendChild(fragmento);
  },

  // ---------- Estadísticas ----------

  renderEstadisticas(stats, contenedorId) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;

    contenedor.innerHTML = "";

    const tarjetas = [
      { label: "Países", valor: stats.totalMunicipios },
      { label: "Partidos disputados", valor: stats.totalPartidos },
      { label: "Victorias", valor: stats.totalVictorias },
      { label: "Empates", valor: stats.totalEmpates },
      { label: "Derrotas", valor: stats.totalDerrotas },
      {
        label: "Duración media",
        valor: stats.duracionMedia
          ? `${String(Math.floor(stats.duracionMedia / 60)).padStart(2, "0")}:${String(stats.duracionMedia % 60).padStart(2, "0")}`
          : "—",
      },
      { label: "Batallas a muerte súbita", valor: stats.muertesSubitas },
      {
        label: "Más victorias",
        valor: stats.masVictorias
          ? stats.masVictorias.nombre + " (" + stats.masVictorias.victorias + ")"
          : "—",
      },
    ];

    const fragmento = document.createDocumentFragment();

    tarjetas.forEach(t => {
      const card = document.createElement("div");
      card.className = "stat-card";

      const valorDiv = document.createElement("div");
      valorDiv.className = "valor";
      if (typeof t.valor === "number") {
        valorDiv.textContent = this.formatearNumero(t.valor);
      } else {
        valorDiv.textContent = t.valor == null || t.valor === "" ? "—" : String(t.valor);
      }
      card.appendChild(valorDiv);

      const labelDiv = document.createElement("div");
      labelDiv.className = "label";
      labelDiv.textContent = t.label || "";
      card.appendChild(labelDiv);

      fragmento.appendChild(card);
    });

    contenedor.appendChild(fragmento);
  },

  // ---------- Configuración ----------

  mostrarEstado(mensaje, tipo = "info") {
    const el = this.obtenerElemento("estado-config");
    if (!el) return;

    el.textContent = mensaje;

    // Colores centralizados según tipo
    const colores = {
      error: "var(--perdedor)",
      ok: "var(--verde)",
      info: "var(--info)",
    };
    el.style.color = colores[tipo] || colores.info;
  },
};

window.UI = UI;
