// ============================================================
// ESPAÑA EN GUERRA — Presentación de la arena
// ============================================================

(function () {
  "use strict";

  const canvas = document.getElementById("arena-canvas");
  if (!canvas) return;

  const context = canvas.getContext("2d");
  const REDUCED_CANVAS_EFFECTS = window.matchMedia("(pointer: coarse)").matches;
  const COUNTDOWN_IMAGES = [
    "./assets/cuenta-atras-3.png",
    "./assets/cuenta-atras-2.png",
    "./assets/cuenta-atras-1.png",
    "./assets/cuenta-atras-ya.png",
  ];
  const COUNTDOWN_INTERVAL_MS = 500;
  const HIT_FLASH_COLORS = Object.freeze({
    heal: "#35C77A",
    boost: "#00D9FF",
    spike: "#E05252",
    blade: "#FF8A3D",
    collision: "#E05252",
    overtime: "#E05252",
  });
  const imageCache = new Map();
  const effects = [];
  let lastEventId = 0;
  let lastFrameTime = 0;
  let lastEventText = "";
  let multiLayoutActive = false;
  let multiSignature = "";
  let canvasWidth = 0;
  let canvasHeight = 0;
  let pixelRatio = 1;

  function getElement(id) {
    return document.getElementById(id);
  }

  function shadowBlur(value) {
    return REDUCED_CANVAS_EFFECTS ? Math.min(value, 5) : value;
  }

  function formatTime(seconds) {
    const total = Math.floor(Math.max(0, seconds || 0));
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }

  function imageFor(url) {
    if (!url) return null;
    if (imageCache.has(url)) return imageCache.get(url);

    const image = new Image();
    image.onload = () => {
      imageCache.set(url, image);
    };
    image.onerror = () => {
      imageCache.set(url, null);
    };
    imageCache.set(url, image);
    image.src = url;
    return image;
  }

  function updateParticipant(participant, side, body) {
    const suffix = side.toLowerCase();
    const card = getElement(`card-${suffix}`);
    const nameElement = getElement(`nombre-${suffix}`);
    const locationElement = getElement(`ubicacion-${suffix}`);
    const imageContainer = getElement(`imagen-${suffix}`);
    const imageElement = imageContainer && imageContainer.querySelector("img");
    const fill = getElement(`vida-relleno-${suffix}`);
    const track = getElement(`vida-barra-${suffix}`);
    const health = getElement(`vida-texto-${suffix}`);
    const status = getElement(`estado-${suffix}`);

    const participantName = participant.name || "Country";
    const nameChanged = Boolean(nameElement && nameElement.textContent !== participantName);
    if (nameChanged) nameElement.textContent = participantName;
    if (locationElement) {
      const location = participant.autonomousCommunity || participant.province || "";
      if (locationElement.textContent !== location) locationElement.textContent = location;
    }

    if (imageContainer && imageElement) {
      const url = participant.image || "";
      if (imageContainer.dataset.imageSrc !== url) {
        imageContainer.dataset.imageSrc = url;
        imageElement.onerror = () => imageContainer.classList.remove("tiene-escudo");
        imageElement.onload = () => imageContainer.classList.add("tiene-escudo");
        if (url) {
          imageElement.src = url;
          imageElement.alt = participant.name && participant.name !== "-"
            ? `Coat of arms of ${participant.name}`
            : "";
        } else {
          imageElement.removeAttribute("src");
          imageElement.alt = "";
          imageContainer.classList.remove("tiene-escudo");
        }
      }
      const placeholder = imageContainer.querySelector(".arena-escudo-placeholder");
      if (placeholder) {
        const placeholderText = url
          ? (participant.name || "?").charAt(0).toUpperCase()
          : "-";
        if (placeholder.textContent !== placeholderText) placeholder.textContent = placeholderText;
      }
    }

    if (body && fill && track && health) {
      const hp = Math.max(0, Math.min(100, body.hp));
      const fillWidth = `${hp}%`;
      const hpTexto = String(Math.ceil(hp));
      const ariaValueText = `${hpTexto} of 100 health points`;
      const vidaBaja = hp < 30;
      if (fill.style.width !== fillWidth) fill.style.width = fillWidth;
      if (fill.classList.contains("vida-baja") !== vidaBaja) fill.classList.toggle("vida-baja", vidaBaja);
      if (track.getAttribute("aria-valuenow") !== hpTexto) track.setAttribute("aria-valuenow", hpTexto);
      if (track.getAttribute("aria-valuetext") !== ariaValueText) track.setAttribute("aria-valuetext", ariaValueText);
      const healthText = `${hpTexto} HP`;
      if (health.textContent !== healthText) health.textContent = healthText;
    } else if (health && health.textContent !== "— HP") {
      health.textContent = "— HP";
    }

    if (card && (card.classList.contains("winner") || card.classList.contains("loser"))) {
      card.classList.remove("winner", "loser");
    }
    if (status) {
      const statusText = body && !body.alive ? "ELIMINATED" : "";
      const statusClass = `arena-estado${body && !body.alive ? " eliminado" : ""}`;
      if (status.textContent !== statusText) status.textContent = statusText;
      if (status.className !== statusClass) status.className = statusClass;
    }
    return nameChanged;
  }

  function synchronizeParticipantNameHeights() {
    const names = [getElement("nombre-a"), getElement("nombre-b")].filter(Boolean);
    if (names.length !== 2) return;

    names.forEach(name => { name.style.height = "auto"; });
    const height = Math.ceil(Math.max(...names.map(name => name.getBoundingClientRect().height)) * 10) / 10;
    names.forEach(name => { name.style.height = `${height}px`; });
  }

  function isMulti(participants) {
    return Boolean(participants && participants.length > 2);
  }

  function setMultiLayout(enabled) {
    if (enabled === multiLayoutActive) return;
    multiLayoutActive = enabled;
    const enfrentamiento = getElement("arena-enfrentamiento");
    const multitud = getElement("arena-participantes");
    if (enfrentamiento) enfrentamiento.classList.toggle("oculto", enabled);
    if (multitud) multitud.classList.toggle("oculto", !enabled);
  }

  function renderMultiList(participants) {
    const lista = getElement("arena-participantes-lista");
    if (!lista || !participants) return;
    const signature = participants.map(participant => participant.name).join("|");
    if (signature === multiSignature && lista.children.length === participants.length) return;
    multiSignature = signature;
    lista.textContent = "";

    participants.forEach((participant, index) => {
      const fila = document.createElement("div");
      fila.className = "arena-multitud__fila";
      fila.dataset.index = String(index);

      const bandera = document.createElement("span");
      bandera.className = "arena-multitud__bandera";
      if (participant.image) {
        const img = document.createElement("img");
        img.src = participant.image;
        img.alt = "";
        img.loading = "eager";
        bandera.appendChild(img);
      }
      fila.appendChild(bandera);

      const datos = document.createElement("span");
      datos.className = "arena-multitud__datos";
      const nombre = document.createElement("span");
      nombre.className = "arena-multitud__nombre";
      nombre.textContent = participant.name || "Country";
      const vida = document.createElement("span");
      vida.className = "arena-multitud__vida";
      vida.textContent = "100 HP";
      const barra = document.createElement("span");
      barra.className = "arena-multitud__barra";
      const relleno = document.createElement("span");
      relleno.className = "arena-multitud__relleno";
      barra.appendChild(relleno);
      datos.append(nombre, vida, barra);
      fila.appendChild(datos);

      const estado = document.createElement("span");
      estado.className = "arena-multitud__estado";
      fila.appendChild(estado);

      lista.appendChild(fila);
    });
  }

  function updateMultiHud(state, participants) {
    renderMultiList(participants);
    const lista = getElement("arena-participantes-lista");
    if (!lista || !state) return;

    state.bodies.forEach(body => {
      const fila = lista.children[body.index];
      if (!fila) return;
      const hp = Math.max(0, Math.min(100, body.hp));
      const texto = `${Math.ceil(hp)} HP`;
      const vida = fila.querySelector(".arena-multitud__vida");
      const relleno = fila.querySelector(".arena-multitud__relleno");
      if (vida && vida.textContent !== texto) vida.textContent = texto;
      if (relleno) {
        relleno.style.width = `${hp}%`;
        relleno.classList.toggle("vida-baja", hp < 30);
      }
      fila.classList.toggle("eliminado", !body.alive && !state.ended);
      fila.classList.toggle("vivo", body.alive);
    });
  }

  function updateHud(state, participants) {
    const multi = isMulti(participants);
    setMultiLayout(multi);
    const time = formatTime(state ? state.time : 0);
    const timer = getElement("arena-tiempo");
    const timerMulti = getElement("arena-tiempo-multitud");
    if (timer && timer.textContent !== time) timer.textContent = time;
    if (timerMulti && timerMulti.textContent !== time) timerMulti.textContent = time;
    if (!state || !participants) return;

    if (multi) {
      updateMultiHud(state, participants);
      return;
    }

    const nombreACambiado = updateParticipant(participants[0], "A", state.bodies[0]);
    const nombreBCambiado = updateParticipant(participants[1], "B", state.bodies[1]);
    if (nombreACambiado || nombreBCambiado) synchronizeParticipantNameHeights();
  }

  function setMultiLabel(text) {
    const etiqueta = getElement("arena-multitud-etiqueta");
    if (etiqueta) etiqueta.textContent = text || "";
  }

  function prepareBattle(participants, options = {}) {
    const multi = isMulti(participants);
    setMultiLayout(multi);
    if (multi) {
      if (options.multiLabel) setMultiLabel(options.multiLabel);
      renderMultiList(participants);
      updateMultiHud({ bodies: participants.map((_, index) => ({ index, hp: 100, alive: true })), ended: false }, participants);
      const timerMulti = getElement("arena-tiempo-multitud");
      if (timerMulti) timerMulti.textContent = "00:00";
      setEventText(`${participants.length} countries fight for survival.`);
    }
  }

  function setEventText(text) {
    if (!text || text === lastEventText) return;
    lastEventText = text;
    const element = getElement("arena-evento");
    if (element) element.textContent = text;
  }

  function describeEvent(event, participants) {
    const index = Number.isInteger(event.bodyIndex)
      ? event.bodyIndex
      : event.side === "A" ? 0 : 1;
    const participant = participants[index];
    const name = participant ? participant.name : "A country";
    switch (event.type) {
      case "collision":
        return "Shield clash!";
      case "spike":
        return `${name} hits the spikes · −${event.amount} HP`;
      case "blade":
        return `${name} hits a spinning blade · −${event.amount} HP`;
      case "heal":
        return `${name} recovers +${event.amount} HP`;
      case "boost":
        return `${name} speeds up!`;
      case "overtime":
        return "Time is up! Final showdown activated.";
      case "last-stand":
        return `${name} survives the final impact.`;
      case "unstuck":
        return "Shields regain speed.";
      default:
        return "Impact in the arena!";
    }
  }

  function prepareCanvas() {
    const bounds = canvas.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(bounds.width));
    const nextHeight = Math.max(1, Math.round(bounds.height));
    const nextPixelRatio = Math.min(
      window.devicePixelRatio || 1,
      REDUCED_CANVAS_EFFECTS ? 1.5 : 2
    );
    if (nextWidth === canvasWidth && nextHeight === canvasHeight && nextPixelRatio === pixelRatio) return;

    canvasWidth = nextWidth;
    canvasHeight = nextHeight;
    pixelRatio = nextPixelRatio;
    canvas.width = Math.round(canvasWidth * pixelRatio);
    canvas.height = Math.round(canvasHeight * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  function interpolateBodyPosition(body, previousState, alpha) {
    const linearX = previousState.x + (body.x - previousState.x) * alpha;
    const linearY = previousState.y + (body.y - previousState.y) * alpha;
    const stepDuration = BattleSimulation.STEP;
    const expectedX = previousState.x + previousState.vx * stepDuration;
    const expectedY = previousState.y + previousState.vy * stepDuration;
    const positionCorrection = Math.hypot(body.x - expectedX, body.y - expectedY);
    const velocityChange = Math.hypot(
      body.vx - previousState.vx,
      body.vy - previousState.vy
    ) * stepDuration;

    if (Math.max(positionCorrection, velocityChange) < 0.05) {
      return { x: linearX, y: linearY };
    }

    const alphaSquared = alpha * alpha;
    const alphaCubed = alphaSquared * alpha;
    const startWeight = 2 * alphaCubed - 3 * alphaSquared + 1;
    const startTangentWeight = alphaCubed - 2 * alphaSquared + alpha;
    const endWeight = -2 * alphaCubed + 3 * alphaSquared;
    const endTangentWeight = alphaCubed - alphaSquared;

    return {
      x: startWeight * previousState.x +
        startTangentWeight * stepDuration * previousState.vx +
        endWeight * body.x +
        endTangentWeight * stepDuration * body.vx,
      y: startWeight * previousState.y +
        startTangentWeight * stepDuration * previousState.vy +
        endWeight * body.y +
        endTangentWeight * stepDuration * body.vy,
    };
  }

  function drawArena(state, participants, renderDelta = 0, previousBodyStates = null, interpolationAlpha = 1) {
    prepareCanvas();
    context.clearRect(0, 0, canvasWidth, canvasHeight);

    const radius = state ? state.arenaRadius : BattleSimulation.CONFIG.arenaRadius;
    const scale = Math.min(canvasWidth, canvasHeight) / (radius * 2 + 38);
    context.save();
    context.translate(canvasWidth / 2, canvasHeight / 2);
    context.scale(scale, scale);

    const glow = context.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius * 1.2);
    glow.addColorStop(0, "#1B2431");
    glow.addColorStop(0.78, "#121722");
    glow.addColorStop(1, "#080A0F");
    context.fillStyle = glow;
    context.beginPath();
    context.arc(0, 0, radius + 16, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = "rgba(212, 175, 55, 0.78)";
    context.lineWidth = 3;
    context.shadowColor = "rgba(212, 175, 55, 0.34)";
    context.shadowBlur = shadowBlur(18);
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.stroke();
    context.shadowBlur = 0;

    context.strokeStyle = "rgba(163, 173, 186, 0.15)";
    context.lineWidth = 1;
    context.shadowColor = "rgba(77, 157, 224, 0.22)";
    context.shadowBlur = shadowBlur(12);
    context.setLineDash([]);
    context.beginPath();
    context.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.shadowBlur = 0;

    if (state) {
      for (const spike of state.spikes) drawSpike(spike, state.time);
      for (const blade of state.blades) drawBlade(blade);
      for (const pickup of state.healing) drawHealing(pickup, state.time);
      for (const boost of state.speedBoosts) drawSpeedBoost(boost, state.time);

      for (const event of state.events) {
        if (event.id <= lastEventId) continue;
        effects.push({ x: event.x, y: event.y, type: event.type, age: 0 });
        lastEventId = event.id;
      }
      drawEffects(renderDelta);
      for (const body of state.bodies) {
        const participant = participants && participants[body.index];
        const previousState = previousBodyStates && previousBodyStates[body.index];
        const position = previousState
          ? interpolateBodyPosition(body, previousState, interpolationAlpha)
          : body;
        const x = position.x;
        const y = position.y;
        const side = body.index === 0 ? "A" : body.index === 1 ? "B" : String(body.index);
        drawBody(body, participant, side, x, y);
      }
    }

    context.restore();
  }

  function drawSpike(spike, time = 0) {
    let appear = 1;
    if (spike.spawnAt !== undefined) {
      const duration = spike.appearDuration || 0.45;
      appear = Math.min(1, Math.max(0, (time - spike.spawnAt) / duration));
      if (appear <= 0) return;
    }
    const eased = appear * appear * (3 - 2 * appear);
    const distance = Math.hypot(spike.x, spike.y);
    const directionX = distance > 0.001 ? spike.x / distance : 1;
    const directionY = distance > 0.001 ? spike.y / distance : 0;
    const entryOffset = (spike.entryDistance || 0) * (1 - eased);
    const drawX = spike.x + directionX * entryOffset;
    const drawY = spike.y + directionY * entryOffset;
    const scale = 0.25 + eased * 0.75;

    const spikeCount = 14;
    const phase = Math.atan2(spike.y, spike.x);
    context.save();
    context.translate(drawX, drawY);
    context.rotate(phase);
    context.scale(scale, scale);
    context.globalAlpha = 0.2 + eased * 0.8;
    context.lineJoin = "miter";
    context.shadowColor = "rgba(224, 82, 82, 0.75)";
    context.shadowBlur = shadowBlur(10);
    context.fillStyle = "#B23333";
    context.strokeStyle = "#F07A7A";
    context.lineWidth = 1.5;
    context.beginPath();
    for (let index = 0; index < spikeCount * 2; index += 1) {
      const tooth = Math.floor(index / 2);
      const angle = index * Math.PI / spikeCount;
      const variation = Math.sin(tooth * 2.17 + phase) * 0.12;
      const radius = spike.radius * (index % 2 === 0
        ? 1.18 + variation
        : 0.9 + variation * 0.25);
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  function drawBlade(blade) {
    const x = Math.cos(blade.angle) * blade.length / 2;
    const y = Math.sin(blade.angle) * blade.length / 2;
    context.save();
    context.translate(blade.x, blade.y);
    context.lineCap = "round";
    context.strokeStyle = "rgba(224, 82, 82, 0.22)";
    context.lineWidth = blade.radius * 5;
    context.beginPath();
    context.moveTo(-x, -y);
    context.lineTo(x, y);
    context.stroke();
    context.strokeStyle = "#FF8A3D";
    context.lineWidth = blade.radius * 1.5;
    context.shadowColor = "rgba(255, 138, 61, 0.72)";
    context.shadowBlur = shadowBlur(13);
    context.beginPath();
    context.moveTo(-x, -y);
    context.lineTo(x, y);
    context.stroke();
    context.shadowBlur = 0;
    context.restore();
  }

  function drawHealing(pickup, time) {
    if (!pickup.spawned) return;
    const appear = pickup.appearAt > 0
      ? Math.min(1, Math.max(0, (time - pickup.appearAt) / 0.35))
      : 1;
    const scale = 0.55 + appear * 0.45;
    context.save();
    context.translate(pickup.x, pickup.y);
    context.scale(scale, scale);
    context.globalAlpha = (pickup.active ? 1 : 0.22) * appear;
    context.shadowColor = "rgba(53, 199, 122, 0.85)";
    context.shadowBlur = pickup.active ? shadowBlur(16) : 0;
    context.fillStyle = "#35C77A";
    context.beginPath();
    context.arc(0, 0, pickup.radius, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = "#04140B";
    context.fillRect(-2.5, -9, 5, 18);
    context.fillRect(-9, -2.5, 18, 5);
    if (!pickup.active && pickup.uses < 3) {
      const progress = Math.max(
        0,
        Math.min(1, 1 - (pickup.respawnAt - time) / BattleSimulation.CONFIG.healingCooldown)
      );
      context.globalAlpha = 0.85;
      context.strokeStyle = "rgba(53, 199, 122, 0.75)";
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, pickup.radius + 4, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }

  function drawSpeedBoost(boost, time) {
    if (!boost.spawned) return;
    const appear = boost.appearAt > 0
      ? Math.min(1, Math.max(0, (time - boost.appearAt) / 0.35))
      : 1;
    const baseScale = 15 / boost.radius;
    const visualScale = baseScale * (0.55 + appear * 0.45);
    context.save();
    context.translate(boost.x, boost.y);
    context.scale(visualScale, visualScale);
    context.globalAlpha = (boost.active ? 1 : 0.28) * appear;
    context.shadowColor = "rgba(0, 217, 255, 0.9)";
    context.shadowBlur = boost.active ? shadowBlur(15 + Math.sin(time * 5) * 2) : 0;
    context.fillStyle = "#00D9FF";
    context.beginPath();
    context.arc(0, 0, boost.radius, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = "#B3F4FF";
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = "#00222B";
    context.beginPath();
    context.moveTo(3, -13);
    context.lineTo(-8, 2);
    context.lineTo(-1, 2);
    context.lineTo(-4, 13);
    context.lineTo(9, -4);
    context.lineTo(2, -4);
    context.closePath();
    context.fill();
    if (!boost.active && boost.uses < 3) {
      const progress = Math.max(
        0,
        Math.min(1, 1 - (boost.respawnAt - time) / BattleSimulation.CONFIG.speedBoostCooldown)
      );
      context.globalAlpha = 0.85;
      context.strokeStyle = "rgba(0, 217, 255, 0.9)";
      context.lineWidth = 2 / baseScale;
      context.beginPath();
      context.arc(
        0,
        0,
        boost.radius + 4 / baseScale,
        -Math.PI / 2,
        -Math.PI / 2 + progress * Math.PI * 2
      );
      context.stroke();
    }
    context.restore();
  }

  function drawEffects(delta) {
    for (let index = effects.length - 1; index >= 0; index -= 1) {
      const effect = effects[index];
      effect.age += delta;
      const duration = effect.type === "elimination" ? 0.9 : 0.55;
      if (effect.age > duration) {
        effects.splice(index, 1);
        continue;
      }
      const progress = effect.age / duration;
      if (effect.type === "elimination") {
        context.globalAlpha = 1 - progress;
        effect.particles.forEach(particle => {
          const distance = particle.speed * progress;
          context.fillStyle = particle.color;
          context.beginPath();
          context.arc(
            effect.x + Math.cos(particle.angle) * distance,
            effect.y + Math.sin(particle.angle) * distance,
            Math.max(0.7, particle.radius * (1 - progress)),
            0,
            Math.PI * 2
          );
          context.fill();
        });
        context.globalAlpha = 1;
        continue;
      }
      context.globalAlpha = 1 - progress;
      context.strokeStyle = HIT_FLASH_COLORS[effect.type] || "#FF8A3D";
      context.lineWidth = 2 + (1 - progress) * 3;
      context.beginPath();
      context.arc(effect.x, effect.y, 5 + progress * 34, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
  }

  function drawBody(body, participant, side, x, y) {
    context.save();
    context.translate(x, y);
    context.scale(0.85, 0.85);
    if (!body.alive) {
      context.restore();
      return;
    }

    const hit = body.hitFlash > 0;
    const hitColor = HIT_FLASH_COLORS[body.hitFlashType] || "#F5F5F5";
    context.shadowColor = hit ? hitColor : "rgba(225, 233, 245, 0.45)";
    context.shadowBlur = shadowBlur(hit ? 30 : 12);
    context.fillStyle = hit ? hitColor : "rgba(11, 17, 27, 0.94)";
    context.beginPath();
    context.arc(0, 0, body.radius, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;

    const image = participant && imageFor(participant.image);
    context.save();
    context.beginPath();
    const flagRadius = Math.max(0, body.radius - 1);
    context.arc(0, 0, flagRadius, 0, Math.PI * 2);
    context.clip();
    if (image && image.complete && image.naturalWidth > 0) {
      const box = flagRadius * 2;
      const ratio = Math.max(box / image.naturalWidth, box / image.naturalHeight);
      const width = image.naturalWidth * ratio;
      const height = image.naturalHeight * ratio;
      context.drawImage(image, -width / 2, -height / 2, width, height);
    } else {
      context.fillStyle = "#F5F5F5";
      context.font = `700 ${body.radius}px "Rajdhani", sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText((participant && participant.name || side).charAt(0).toUpperCase(), 0, 1);
    }
    context.restore();
    drawHealthRing(body);
    if (hit) {
      context.shadowColor = hitColor;
      context.shadowBlur = shadowBlur(30);
      context.strokeStyle = hitColor;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(0, 0, body.radius - 1, 0, Math.PI * 2);
      context.stroke();
      context.shadowBlur = 0;
    }
    context.restore();
  }

  function drawHealthRing(body) {
    const hp = Math.max(0, Math.min(100, body.hp));
    const radius = body.radius + 3;
    const startAngle = -Math.PI / 2;
    context.save();
    context.lineWidth = 4;
    context.lineCap = "round";
    context.strokeStyle = "rgba(255, 255, 255, 0.3)";
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.stroke();

    if (hp > 0) {
      const color = hp > 60 ? "#35C77A" : hp >= 30 ? "#F0D67A" : "#E05252";
      context.strokeStyle = color;
      context.shadowColor = color;
      context.shadowBlur = shadowBlur(hp < 30 ? 13 : 9);
      context.beginPath();
      context.arc(0, 0, radius, startAngle, startAngle + Math.PI * 2 * hp / 100);
      context.stroke();
    }
    context.shadowBlur = 0;
    context.restore();
  }

  function render(state, participants, eventText, previousBodyStates = null, interpolationAlpha = 1) {
    updateHud(state, participants);
    if (eventText) setEventText(eventText);
    const now = performance.now();
    const delta = lastFrameTime ? Math.min((now - lastFrameTime) / 1000, 0.1) : 0;
    lastFrameTime = now;
    drawArena(state, participants, delta, previousBodyStates, interpolationAlpha);
  }

  function renderResult(state, participants, savedBattle) {
    render(state, participants);

    if (isMulti(participants)) {
      const result = state.result || {};
      const winnerIndex = Number.isInteger(result.winnerIndex)
        ? result.winnerIndex
        : 0;
      const winner = participants[winnerIndex] || { name: "Country" };
      const health = result.remainingHp != null ? result.remainingHp : 0;
      const clasificacion = Array.isArray(result.classification) && result.classification.length
        ? result.classification
        : [winnerIndex];
      const podio = clasificacion.slice(0, 3);
      setEventText(`${winner.name} survives · ${Math.ceil(health)} HP remaining`);
      const lista = getElement("arena-participantes-lista");
      if (lista) {
        participants.forEach((_, index) => {
          const fila = lista.children[index];
          if (!fila) return;
          fila.classList.remove("vivo", "eliminado", "ganador", "segundo", "tercero");
          const estado = fila.querySelector(".arena-multitud__estado");
          if (index === podio[0]) {
            fila.classList.add("ganador");
            if (estado) estado.textContent = "WINNER";
          } else if (index === podio[1]) {
            fila.classList.add("segundo");
            if (estado) estado.textContent = "2ND";
          } else if (index === podio[2]) {
            fila.classList.add("tercero");
            if (estado) estado.textContent = "3RD";
          } else {
            fila.classList.add("eliminado");
            if (estado) estado.textContent = "ELIMINATED";
          }
        });
      }
      return;
    }

    const winnerSide = savedBattle ? savedBattle.ganador : state.winner;
    const winnerIndex = winnerSide === "A" ? 0 : 1;
    const winner = participants[winnerIndex];
    const health = savedBattle
      ? savedBattle[`vidaFinal${winnerSide}`]
      : state.result.remainingHp;
    setEventText(`${winner.name} survives · ${Math.ceil(health)} HP remaining`);
    const winnerStatus = getElement(`estado-${winnerSide.toLowerCase()}`);
    if (winnerStatus) {
      winnerStatus.textContent = "WINNER";
      winnerStatus.className = "arena-estado ganador";
    }
    const loserStatus = getElement(`estado-${winnerSide === "A" ? "b" : "a"}`);
    if (loserStatus) {
      loserStatus.textContent = "ELIMINATED";
      loserStatus.className = "arena-estado eliminado";
    }
    const winnerCard = getElement(`card-${winnerSide.toLowerCase()}`);
    const loserCard = getElement(`card-${winnerSide === "A" ? "b" : "a"}`);
    if (winnerCard) winnerCard.classList.add("winner");
    if (loserCard) loserCard.classList.add("loser");
  }

  function setParticipantImages(participants) {
    let nombreCambiado = false;
    for (let index = 0; index < 2; index += 1) {
      nombreCambiado = updateParticipant(
        participants[index],
        index === 0 ? "A" : "B",
        null
      ) || nombreCambiado;
    }
    if (nombreCambiado) synchronizeParticipantNameHeights();
  }

  function prepareRoulette(participants = []) {
    clear();
    for (const participant of participants) {
      if (participant && participant.image) imageFor(participant.image);
    }
    getElement("arena-enfrentamiento").classList.add("sorteando");
    setEventText("Drawing countries...");
  }

  function updateRouletteNames(names) {
    let nombreCambiado = false;
    for (let index = 0; index < 2; index += 1) {
      const nombre = getElement(`nombre-${index === 0 ? "a" : "b"}`);
      if (nombre.textContent !== names[index].name) {
        nombre.textContent = names[index].name;
        nombreCambiado = true;
      }
      getElement(`ubicacion-${index === 0 ? "a" : "b"}`).textContent = "";
    }
    if (nombreCambiado) synchronizeParticipantNameHeights();
  }

  function fixRoulette(participants) {
    setParticipantImages(participants);
    getElement("arena-enfrentamiento").classList.remove("sorteando");
  }

  function clear() {
    lastEventId = 0;
    lastEventText = "";
    effects.length = 0;
    multiSignature = "";
    setMultiLayout(false);
    const listaParticipantes = getElement("arena-participantes-lista");
    if (listaParticipantes) listaParticipantes.textContent = "";
    const timerMulti = getElement("arena-tiempo-multitud");
    if (timerMulti) timerMulti.textContent = "00:00";
    const countdown = getElement("arena-cuenta-atras");
    if (countdown) {
      countdown.classList.remove("visible");
      countdown.removeAttribute("src");
    }
    getElement("arena-enfrentamiento").classList.remove("sorteando");
    const participants = [
      { name: "-", image: "" },
      { name: "-", image: "" },
    ];
    setParticipantImages(participants);
    for (const side of ["a", "b"]) {
      const health = getElement(`vida-texto-${side}`);
      const fill = getElement(`vida-relleno-${side}`);
      const track = getElement(`vida-barra-${side}`);
      const status = getElement(`estado-${side}`);
      if (health) health.textContent = "— HP";
      if (fill) fill.style.width = "0%";
      if (track) {
        track.setAttribute("aria-valuenow", "0");
        track.setAttribute("aria-valuetext", "No health data available");
      }
      if (status) {
        status.textContent = "";
        status.className = "arena-estado";
      }
      getElement(`card-${side}`).classList.remove("winner", "loser");
    }
    getElement("arena-tiempo").textContent = "00:00";
    setEventText("Press ▶ to draw countries and begin.");
    drawArena(null, null);
  }

  function showLegacyBattle(battle, participants) {
    lastEventText = "";
    effects.length = 0;
    getElement("arena-enfrentamiento").classList.remove("sorteando");
    setParticipantImages(participants);
    for (const side of ["a", "b"]) {
      const health = getElement(`vida-texto-${side}`);
      const fill = getElement(`vida-relleno-${side}`);
      const track = getElement(`vida-barra-${side}`);
      const status = getElement(`estado-${side}`);
      const card = getElement(`card-${side}`);
      if (health) health.textContent = "— HP";
      if (fill) fill.style.width = "0%";
      if (track) {
        track.setAttribute("aria-valuenow", "0");
        track.setAttribute("aria-valuetext", "No health data available");
      }
      if (status) {
        status.textContent = "";
        status.className = "arena-estado";
      }
      if (card) card.classList.remove("winner", "loser");
    }
    getElement("arena-tiempo").textContent = "--:--";
    const winner = battle.ganador === "A" ? participants[0] : participants[1];
    const eventText = battle.ganador
      ? `Last saved result: ${winner.name} won.`
      : "Last saved result: draw.";
    setEventText(eventText);
    if (battle.ganador === "A" || battle.ganador === "B") {
      const winnerSuffix = battle.ganador.toLowerCase();
      const loserSuffix = battle.ganador === "A" ? "b" : "a";
      const winnerCard = getElement(`card-${winnerSuffix}`);
      const winnerStatus = getElement(`estado-${winnerSuffix}`);
      const loserStatus = getElement(`estado-${loserSuffix}`);
      if (winnerCard) winnerCard.classList.add("winner");
      if (winnerStatus) {
        winnerStatus.textContent = "WINNER";
        winnerStatus.className = "arena-estado ganador";
      }
      if (loserStatus) {
        loserStatus.textContent = "LOSER";
        loserStatus.className = "arena-estado eliminado";
      }
    }
    drawArena(null, null);
  }

  function run(simulation, participants, options = {}) {
    lastEventId = simulation.state.eventId;
    lastEventText = "";
    effects.length = 0;
    const speed = Number.isFinite(options.speed) && options.speed > 0 ? options.speed : 1;
    const aliveBefore = simulation.state.bodies.map(body => body.alive);
    const previousBodyStates = simulation.state.bodies.map(body => ({
      x: body.x,
      y: body.y,
      vx: body.vx,
      vy: body.vy,
    }));
    let active = true;
    let frameId = null;
    let countdownTimer = null;
    let countdownIndex = 0;
    let previousTime = null;
    let accumulator = 0;
    let finishedAt = null;
    let resolveRun;
    let rejectRun;

    getElement("arena-enfrentamiento").classList.remove("sorteando");
    prepareBattle(participants, options);
    if (isMulti(participants)) {
      setEventText(`${participants.length} countries fight for survival.`);
    } else {
      const nameA = participants[0].name || "Country A";
      const nameB = participants[1].name || "Country B";
      setEventText(`Who survives: ${nameA} or ${nameB}?`);
    }

    const promise = new Promise((resolve, reject) => {
      resolveRun = resolve;
      rejectRun = reject;
    });

    function startFight() {
      if (!active) return;
      try {
        const countdown = getElement("arena-cuenta-atras");
        if (countdown) {
          countdown.classList.remove("visible");
          countdown.removeAttribute("src");
        }
        if (typeof options.onFightStart === "function") options.onFightStart();
        frameId = requestAnimationFrame(frame);
      } catch (error) {
        active = false;
        rejectRun(error);
      }
    }

    function showNextCountdownNumber() {
      if (!active) return;
      countdownTimer = null;
      const countdown = getElement("arena-cuenta-atras");
      if (!countdown || countdownIndex >= COUNTDOWN_IMAGES.length) {
        startFight();
        return;
      }
      try {
        if (countdownIndex === 0) {
          render(simulation.state, participants, undefined, previousBodyStates, 1);
        }
        window.Sonidos.reproducirCuentaAtras(countdownIndex);
        countdown.src = COUNTDOWN_IMAGES[countdownIndex];
        countdown.classList.remove("visible");
        void countdown.offsetWidth;
        countdown.classList.add("visible");
        countdownIndex += 1;
        countdownTimer = window.setTimeout(showNextCountdownNumber, COUNTDOWN_INTERVAL_MS);
      } catch (error) {
        active = false;
        rejectRun(error);
      }
    }

    function frame(timestamp) {
      if (!active) return;
      try {
        if (document.visibilityState === "hidden") {
          previousTime = timestamp;
          frameId = requestAnimationFrame(frame);
          return;
        }

        if (previousTime !== null && !simulation.state.ended) {
          accumulator += Math.min((timestamp - previousTime) / 1000, 0.1) * speed;
          let steps = 0;
          while (accumulator >= BattleSimulation.STEP && steps < 6 && !simulation.state.ended) {
            for (const body of simulation.state.bodies) {
              const previousState = previousBodyStates[body.index];
              previousState.x = body.x;
              previousState.y = body.y;
              previousState.vx = body.vx;
              previousState.vy = body.vy;
            }
            const events = simulation.step();
            accumulator -= BattleSimulation.STEP;
            steps += 1;
            simulation.state.bodies.forEach(body => {
              if (aliveBefore[body.index] && !body.alive) {
                const particles = Array.from({ length: 20 }, (_, index) => ({
                  angle: (index * Math.PI * 2) / 20 + (index % 3 - 1) * 0.06,
                  speed: 58 + (index % 5) * 19,
                  radius: 2 + (index % 3),
                  color: index % 3 === 0 ? "#FFE99A" : index % 3 === 1 ? "#FF8A3D" : "#E05252",
                }));
                effects.push({
                  x: body.x,
                  y: body.y,
                  type: "elimination",
                  age: 0,
                  particles,
                });
              }
              aliveBefore[body.index] = body.alive;
            });
            for (const event of events) {
              const text = describeEvent(event, participants);
              setEventText(text);
              if (options.onEvent) options.onEvent(event);
            }
          }
        }
        if (simulation.state.ended && finishedAt === null) {
          finishedAt = timestamp;
        }
        previousTime = timestamp;
        const interpolationAlpha = simulation.state.ended
          ? 1
          : Math.min(accumulator / BattleSimulation.STEP, 1);
        render(simulation.state, participants, undefined, previousBodyStates, interpolationAlpha);

        if (simulation.state.ended) {
          if (timestamp - finishedAt >= 850) {
            active = false;
            renderResult(simulation.state, participants);
            resolveRun(simulation.state.result);
            return;
          }
        }
        frameId = requestAnimationFrame(frame);
      } catch (error) {
        active = false;
        if (frameId !== null) cancelAnimationFrame(frameId);
        rejectRun(error);
      }
    }

    showNextCountdownNumber();
    return {
      promise,
      cancel() {
        if (!active) return;
        active = false;
        if (frameId !== null) cancelAnimationFrame(frameId);
        if (countdownTimer !== null) window.clearTimeout(countdownTimer);
        const countdown = getElement("arena-cuenta-atras");
        if (countdown) {
          countdown.classList.remove("visible");
          countdown.removeAttribute("src");
        }
        resolveRun({ cancelled: true });
      },
    };
  }

  window.addEventListener("resize", synchronizeParticipantNameHeights);

  window.BattleView = {
    clear,
    fixRoulette,
    prepareBattle,
    prepareRoulette,
    render,
    renderResult,
    run,
    setMultiLabel,
    showLegacyBattle,
    updateRouletteNames,
  };
})();
