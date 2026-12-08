// ============================================================
// ESPAÑA EN GUERRA — Efectos de sonido
// ============================================================

(function () {
  "use strict";

  const STORAGE_KEY = "espanaenguerra_sonidos";
  let activados = true;
  let contexto = null;

  try {
    activados = localStorage.getItem(STORAGE_KEY) !== "false";
  } catch (error) {
    console.warn("[Sonidos] No se pudo leer la preferencia de sonido:", error);
  }

  function obtenerContexto() {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return null;
    if (!contexto) contexto = new AudioContextConstructor();
    return contexto;
  }

  function reproducirTonos(tonos, forma = "sine", volumen = 0.12) {
    if (!activados) return;

    const audio = obtenerContexto();
    if (!audio) return;

    const reproducir = () => {
      if (!activados) return;
      const ahora = audio.currentTime;
      tonos.forEach(({ frecuencia, retraso = 0, duracion = 0.12 }) => {
        const oscilador = audio.createOscillator();
        const ganancia = audio.createGain();
        const inicio = ahora + retraso;
        const fin = inicio + duracion;

        oscilador.type = forma;
        oscilador.frequency.setValueAtTime(frecuencia, inicio);
        ganancia.gain.setValueAtTime(0.0001, inicio);
        ganancia.gain.exponentialRampToValueAtTime(volumen, inicio + 0.015);
        ganancia.gain.exponentialRampToValueAtTime(0.0001, fin);
        oscilador.connect(ganancia);
        ganancia.connect(audio.destination);
        oscilador.start(inicio);
        oscilador.stop(fin + 0.01);
      });
    };

    if (audio.state === "running") {
      reproducir();
    } else {
      audio.resume().then(reproducir).catch((error) => {
        console.warn("[Sonidos] No se pudo iniciar el audio:", error);
      });
    }
  }

  function reproducir(nombre) {
    switch (nombre) {
      case "boton":
        reproducirTonos([{ frecuencia: 460, duracion: 0.045 }], "sine", 0.045);
        break;
      case "navegacion":
        reproducirTonos([
          { frecuencia: 420, duracion: 0.045 },
          { frecuencia: 590, retraso: 0.045, duracion: 0.07 },
        ], "sine", 0.045);
        break;
      case "intro-episodio":
        reproducirTonos([
          { frecuencia: 130.81, duracion: 0.42 },
          { frecuencia: 196, retraso: 0.12, duracion: 0.38 },
          { frecuencia: 261.63, retraso: 0.3, duracion: 0.34 },
          { frecuencia: 392, retraso: 0.5, duracion: 0.36 },
          { frecuencia: 523.25, retraso: 0.72, duracion: 0.42 },
          { frecuencia: 783.99, retraso: 0.96, duracion: 0.55 },
        ], "triangle", 0.045);
        break;
      case "inicio":
        reproducirTonos([
          { frecuencia: 390, duracion: 0.09 },
          { frecuencia: 520, retraso: 0.08, duracion: 0.12 },
        ], "triangle", 0.08);
        break;
      case "impacto":
        reproducirTonos([
          { frecuencia: 180, duracion: 0.08 },
          { frecuencia: 260, retraso: 0.025, duracion: 0.1 },
        ], "triangle", 0.07);
        break;
      case "curacion":
        reproducirTonos([
          { frecuencia: 620, duracion: 0.08 },
          { frecuencia: 820, retraso: 0.07, duracion: 0.13 },
        ], "sine", 0.06);
        break;
      case "aceleracion":
        reproducirTonos([
          { frecuencia: 420, duracion: 0.07 },
          { frecuencia: 880, retraso: 0.05, duracion: 0.16 },
        ], "triangle", 0.075);
        break;
      case "resultado":
        reproducirTonos([
          { frecuencia: 523, duracion: 0.2 },
          { frecuencia: 659, retraso: 0.1, duracion: 0.22 },
          { frecuencia: 784, retraso: 0.21, duracion: 0.35 },
        ], "triangle", 0.1);
        break;
      case "empate":
        reproducirTonos([
          { frecuencia: 440, duracion: 0.2 },
          { frecuencia: 440, retraso: 0.22, duracion: 0.25 },
        ], "sine", 0.08);
        break;
      default:
        break;
    }
  }

  function pasoRuleta(etapa, intervaloMs) {
    const esMunicipio = etapa === "municipios";
    const intervaloInicial = esMunicipio ? 50 : 80;
    const intervaloFinal = esMunicipio ? 400 : 350;
    const progreso = Math.max(0, Math.min(
      (intervaloMs - intervaloInicial) / (intervaloFinal - intervaloInicial),
      1
    ));
    const frecuenciaInicial = esMunicipio ? 920 : 720;
    const frecuencia = frecuenciaInicial - progreso * 360;
    reproducirTonos(
      [{ frecuencia, duracion: 0.028 }],
      esMunicipio ? "square" : "triangle",
      esMunicipio ? 0.022 : 0.028
    );
  }

  function fijarRuleta(etapa) {
    const frecuencia = etapa === "municipios" ? 560 : 760;
    reproducirTonos([{ frecuencia, duracion: 0.075 }], "sine", 0.055);
  }

  function finalizarSorteo(ganador) {
    if (ganador === "A" || ganador === "B") reproducir("resultado");
    else reproducir("empate");
  }

  function reproducirCuentaAtras(paso) {
    const frecuencias = [523.25, 659.25, 783.99];
    if (Number.isInteger(paso) && paso >= 0 && paso < frecuencias.length) {
      reproducirTonos([{ frecuencia: frecuencias[paso], duracion: 0.1 }], "triangle", 0.07);
      return;
    }
    if (paso === frecuencias.length) {
      reproducirTonos([
        { frecuencia: 1046.5, duracion: 0.1 },
        { frecuencia: 1318.51, retraso: 0.09, duracion: 0.18 },
      ], "triangle", 0.08);
    }
  }

  function alternar() {
    activados = !activados;
    try {
      localStorage.setItem(STORAGE_KEY, String(activados));
    } catch (error) {
      console.warn("[Sonidos] No se pudo guardar la preferencia de sonido:", error);
    }
    return activados;
  }

  window.Sonidos = {
    reproducir,
    pasoRuleta,
    fijarRuleta,
    finalizarSorteo,
    reproducirCuentaAtras,
    alternar,
    activados: () => activados,
  };
})();
