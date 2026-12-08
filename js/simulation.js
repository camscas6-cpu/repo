// ============================================================
// ESPAÑA EN GUERRA — Simulación física determinista
// ============================================================

(function (root, factory) {
  const BattleSimulation = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = BattleSimulation;
  }
  if (root) root.BattleSimulation = BattleSimulation;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STEP = 1 / 60;
  const TAU = Math.PI * 2;
  const CONFIG = Object.freeze({
    arenaRadius: 330,
    ballRadius: 58.5,
    initialSpeed: 425,
    maximumSpeed: 450,
    maximumSeconds: 45,
    healingCooldown: 8,
    healingSpawnMinimum: 5,
    healingSpawnMaximum: 10,
    speedBoostCooldown: 5,
    speedBoostSpawnMinimum: 7,
    speedBoostSpawnMaximum: 12,
    speedBoostDuration: 5,
    edgeSpikeAliveCount: 3,
    edgeSpikeAppearSeconds: 0.45,
    ballDamage: 5,
    spikeDamage: 10,
    healAmount: 10,
  });

  function createRandom(seed) {
    let value = seed >>> 0;
    return function random() {
      value += 0x6D2B79F5;
      let next = value;
      next = Math.imul(next ^ (next >>> 15), next | 1);
      next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
      return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function distanceSquared(ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    return dx * dx + dy * dy;
  }

  function createBody(index, x, y, angle, radius) {
    return {
      index,
      x,
      y,
      vx: Math.cos(angle) * CONFIG.initialSpeed,
      vy: Math.sin(angle) * CONFIG.initialSpeed,
      targetSpeed: CONFIG.initialSpeed,
      speedBoostUntil: 0,
      hp: 100,
      radius,
      mass: 1,
      resistance: 1,
      alive: true,
      hitFlash: 0,
      hitFlashType: null,
      contacts: new Set(),
    };
  }

  function create(seed, options = {}) {
    const random = createRandom(seed);
    const arenaRadius = Number.isFinite(options.arenaRadius) && options.arenaRadius > 100
      ? options.arenaRadius
      : CONFIG.arenaRadius;
    const requestedBodies = Number.isFinite(options.bodyCount)
      ? Math.floor(options.bodyCount)
      : 2;
    const bodyCount = requestedBodies >= 2 && requestedBodies <= 8 ? requestedBodies : 2;
    const isBattleRoyale = bodyCount > 2;
    const baseRadius = Number.isFinite(options.ballRadius) && options.ballRadius > 0
      ? options.ballRadius
      : CONFIG.ballRadius;
    // Las batallas de clasificación (8/7) usan esferas un 25 % más pequeñas.
    const radius = isBattleRoyale ? baseRadius * 0.75 : baseRadius;
    let angle = Number.isFinite(options.startAngle) ? options.startAngle : random() * TAU;
    let startSide = options.startSide === -1 || options.startSide === 1
      ? options.startSide
      : random() < 0.5 ? -1 : 1;
    const spawnDistance = arenaRadius * 0.45;
    let axisX = Math.cos(angle) * startSide;
    let axisY = Math.sin(angle) * startSide;
    let bodies;
    if (!isBattleRoyale) {
      const aHeading = random() * TAU;
      const bHeading = random() * TAU;
      bodies = [
        createBody(0, -axisX * spawnDistance, -axisY * spawnDistance, aHeading, radius),
        createBody(1, axisX * spawnDistance, axisY * spawnDistance, bHeading, radius),
      ];
    } else {
      const spawnRadius = arenaRadius * 0.6;
      const offset = random() * TAU;
      bodies = [];
      for (let index = 0; index < bodyCount; index += 1) {
        const spawnAngle = offset + (index * TAU) / bodyCount;
        const heading = spawnAngle + Math.PI + (random() - 0.5) * 0.9;
        bodies.push(createBody(
          index,
          Math.cos(spawnAngle) * spawnRadius,
          Math.sin(spawnAngle) * spawnRadius,
          heading,
          radius
        ));
      }
      angle = offset;
      startSide = 1;
      axisX = Math.cos(offset);
      axisY = Math.sin(offset);
    }

    const spikeRadius = 13;
    const maximumSpikeDistance = Math.max(0, arenaRadius - radius - spikeRadius);
    const minimumSpikeDistance = Math.min(
      maximumSpikeDistance,
      Math.max(spikeRadius + 8, arenaRadius * 0.16)
    );
    const spikeSafetyMargin = 10;
    const spikes = [];
    for (let attempt = 0; attempt < 60 && spikes.length < 1; attempt += 1) {
      const spikeAngle = random() * TAU;
      const position = minimumSpikeDistance +
        random() * (maximumSpikeDistance - minimumSpikeDistance);
      const x = Math.cos(spikeAngle) * position;
      const y = Math.sin(spikeAngle) * position;
      const overlapsBody = bodies.some(body =>
        Math.hypot(x - body.x, y - body.y) <
          body.radius + spikeRadius + spikeSafetyMargin
      );
      const overlapsSpike = spikes.some(spike =>
        Math.hypot(x - spike.x, y - spike.y) <
          spikeRadius * 2 + spikeSafetyMargin
      );
      if (overlapsBody || overlapsSpike) continue;
      spikes.push({ id: `spike-${spikes.length}`, x, y, radius: spikeRadius });
    }
    while (spikes.length < 1) {
      const index = spikes.length;
      const fallbackAngle = angle + Math.PI / 2 + index * Math.PI;
      spikes.push({
        id: `spike-${index}`,
        x: Math.cos(fallbackAngle) * maximumSpikeDistance,
        y: Math.sin(fallbackAngle) * maximumSpikeDistance,
        radius: spikeRadius,
      });
    }

    const bladeLength = arenaRadius * 0.16;
    const bladeRadius = 6;
    const maximumBladeDistance = Math.max(
      0,
      Math.min(
        arenaRadius * 0.52,
        arenaRadius - radius - bladeLength / 2 - bladeRadius
      )
    );
    const minimumBladeDistance = Math.min(arenaRadius * 0.2, maximumBladeDistance);
    const bladeSpikeGap = spikeRadius + bladeLength / 2 + 30;
    let bladeAngle = random() * TAU;
    let bladeDistance = minimumBladeDistance +
      random() * (maximumBladeDistance - minimumBladeDistance);
    let bladeClear = spikes.every(spike =>
      Math.hypot(
        Math.cos(bladeAngle) * bladeDistance - spike.x,
        Math.sin(bladeAngle) * bladeDistance - spike.y
      ) >= bladeSpikeGap
    );
    for (let attempt = 0; !bladeClear && attempt < 60; attempt += 1) {
      bladeAngle = random() * TAU;
      bladeDistance = minimumBladeDistance +
        random() * (maximumBladeDistance - minimumBladeDistance);
      bladeClear = spikes.every(spike =>
        Math.hypot(
          Math.cos(bladeAngle) * bladeDistance - spike.x,
          Math.sin(bladeAngle) * bladeDistance - spike.y
        ) >= bladeSpikeGap
      );
    }
    if (!bladeClear && spikes.length > 0) {
      const spike = spikes[0];
      bladeAngle = Math.atan2(spike.y, spike.x) + Math.PI;
      bladeDistance = maximumBladeDistance;
    }
    const blades = [
      {
        id: "blade-0",
        x: Math.cos(bladeAngle) * bladeDistance,
        y: Math.sin(bladeAngle) * bladeDistance,
        angle: bladeAngle + Math.PI / 2,
        omega: 0.92,
        length: bladeLength,
        radius: bladeRadius,
      },
    ];

    const healAngle = angle + Math.PI / 2;
    const healDistance = arenaRadius * 0.22;
    const healing = [
      {
        id: "heal-0",
        x: Math.cos(healAngle) * healDistance,
        y: Math.sin(healAngle) * healDistance,
        radius: 15,
        active: false,
        spawned: false,
        spawnAt: CONFIG.healingSpawnMinimum +
          random() * (CONFIG.healingSpawnMaximum - CONFIG.healingSpawnMinimum),
        appearAt: 0,
        respawnAt: 0,
        uses: 0,
      },
    ];
    healing[0].respawnAt = healing[0].spawnAt;
    const speedBoosts = [
      {
        id: "boost-0",
        x: 0,
        y: 0,
        radius: 24,
        active: false,
        spawned: false,
        spawnAt: CONFIG.speedBoostSpawnMinimum +
          random() * (CONFIG.speedBoostSpawnMaximum - CONFIG.speedBoostSpawnMinimum),
        appearAt: 0,
        respawnAt: 0,
        uses: 0,
      },
    ];
    speedBoosts[0].respawnAt = speedBoosts[0].spawnAt;

    const state = {
      seed: seed >>> 0,
      time: 0,
      step: 0,
      arenaRadius,
      bodies,
      bodyCount,
      isBattleRoyale,
      softRadius: arenaRadius,
      eliminationOrder: [],
      lastEliminationTime: 0,
      spikes,
      blades,
      healing,
      speedBoosts,
      events: [],
      eventId: 0,
      ended: false,
      edgeSpikesSpawned: false,
      winner: null,
      winnerIndex: null,
      result: null,
      pairSeparated: true,
      startSide,
      spawnAxisX: axisX,
      spawnAxisY: axisY,
    };

    function emit(type, body, amount, x = body.x, y = body.y) {
      const event = {
        id: ++state.eventId,
        type,
        side: body.index === 0 ? "A" : body.index === 1 ? "B" : String(body.index),
        bodyIndex: body.index,
        amount,
        x,
        y,
        time: state.time,
      };
      state.events.push(event);
      if (state.events.length > 180) state.events.shift();
    }

    function takeDamage(body, amount, type, x, y) {
      if (!body.alive || body.hp <= 0) return;
      body.hp = Math.max(0, body.hp - amount * body.resistance);
      body.hitFlash = 0.24;
      body.hitFlashType = type;
      emit(type, body, amount, x, y);
      if (isBattleRoyale && body.hp <= 0) {
        body.alive = false;
        if (!state.eliminationOrder.includes(body.index)) {
          state.eliminationOrder.push(body.index);
          state.lastEliminationTime = state.time;
        }
      }
    }

    function heal(body, amount, x, y) {
      if (!body.alive || body.hp >= 100) return false;
      const recovered = Math.min(amount, 100 - body.hp);
      body.hp += recovered;
      body.hitFlash = 0.18;
      body.hitFlashType = "heal";
      emit("heal", body, recovered, x, y);
      return true;
    }

    function finish() {
      if (state.ended) return;

      if (isBattleRoyale) {
        const alive = state.bodies.filter(body => body.alive);
        if (alive.length > 1) return;

        let survivor = alive[0];
        if (!survivor) {
          // Todos han caído en el mismo paso: el último eliminado sobrevive.
          const lastIndex = state.eliminationOrder[state.eliminationOrder.length - 1];
          survivor = state.bodies[lastIndex] || state.bodies[0];
          survivor.alive = true;
          survivor.hp = Math.max(1, survivor.hp);
          const position = state.eliminationOrder.lastIndexOf(survivor.index);
          if (position >= 0) state.eliminationOrder.splice(position, 1);
          emit("last-stand", survivor, 0);
        }

        state.winnerIndex = survivor.index;
        state.winner = survivor.index === 0 ? "A" : survivor.index === 1 ? "B" : String(survivor.index);
        state.ended = true;
        const eliminationOrder = state.eliminationOrder.slice();
        state.result = {
          winner: state.winner,
          winnerIndex: survivor.index,
          remainingHp: survivor.hp,
          duration: state.time,
          seed: state.seed,
          reason: "elimination",
          bodyCount,
          eliminationOrder,
          classification: [survivor.index, ...eliminationOrder.slice().reverse()],
        };
        return;
      }

      const [a, b] = state.bodies;
      if (a.hp <= 0 && b.hp <= 0) {
        const survivor = random() < 0.5 ? a : b;
        const eliminated = survivor === a ? b : a;
        survivor.hp = 1;
        survivor.alive = true;
        eliminated.hp = 0;
        eliminated.alive = false;
        emit("last-stand", survivor, 0);
      } else if (a.hp <= 0) {
        a.hp = 0;
        a.alive = false;
      } else if (b.hp <= 0) {
        b.hp = 0;
        b.alive = false;
      } else {
        return;
      }

      state.winner = a.alive ? "A" : "B";
      state.ended = true;
      state.result = {
        winner: state.winner,
        remainingHp: a.alive ? a.hp : b.hp,
        duration: state.time,
        seed: state.seed,
        reason: state.time >= CONFIG.maximumSeconds ? "overtime" : "elimination",
      };
    }

    function keepInsideArena(body) {
      const boundary = isBattleRoyale ? state.softRadius : arenaRadius;
      const maximumDistance = boundary - body.radius;
      const distance = Math.hypot(body.x, body.y);
      if (distance <= maximumDistance) return;

      const normalX = body.x / distance;
      const normalY = body.y / distance;
      body.x = normalX * maximumDistance;
      body.y = normalY * maximumDistance;
      const outwardSpeed = body.vx * normalX + body.vy * normalY;
      if (outwardSpeed > 0) {
        body.vx -= 1.92 * outwardSpeed * normalX;
        body.vy -= 1.92 * outwardSpeed * normalY;
      }
    }

    const bodyContacts = new Set();

    function resolveBallCollision() {
      const bodies = state.bodies;
      for (let i = 0; i < bodies.length; i += 1) {
        const a = bodies[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < bodies.length; j += 1) {
          const b = bodies[j];
          const contactKey = `${i}-${j}`;
          if (!b.alive) {
            bodyContacts.delete(contactKey);
            if (i === 0 && j === 1) state.pairSeparated = true;
            continue;
          }

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minimumDistance = a.radius + b.radius;
          const distance = Math.hypot(dx, dy);
          if (distance >= minimumDistance) {
            if (distance > minimumDistance + 3) {
              bodyContacts.delete(contactKey);
              if (i === 0 && j === 1) state.pairSeparated = true;
            }
            continue;
          }

          const normalX = distance > 0.001 ? dx / distance : state.spawnAxisX;
          const normalY = distance > 0.001 ? dy / distance : state.spawnAxisY;
          const overlap = minimumDistance - distance;
          a.x -= normalX * overlap * 0.5;
          a.y -= normalY * overlap * 0.5;
          b.x += normalX * overlap * 0.5;
          b.y += normalY * overlap * 0.5;

          const relativeSpeed = (b.vx - a.vx) * normalX + (b.vy - a.vy) * normalY;
          if (relativeSpeed < 0) {
            const impulse = -(1 + 0.88) * relativeSpeed / (1 / a.mass + 1 / b.mass);
            a.vx -= impulse * normalX / a.mass;
            a.vy -= impulse * normalY / a.mass;
            b.vx += impulse * normalX / b.mass;
            b.vy += impulse * normalY / b.mass;

            if (!bodyContacts.has(contactKey)) {
              takeDamage(a, CONFIG.ballDamage, "collision");
              takeDamage(b, CONFIG.ballDamage, "collision");
              bodyContacts.add(contactKey);
              if (i === 0 && j === 1) state.pairSeparated = false;
            }
          }
        }
      }
    }

    function resolveSpike(body, spike) {
      if (!body.alive) return;
      if (spike.activeAt !== undefined && state.time < spike.activeAt) return;
      const dx = body.x - spike.x;
      const dy = body.y - spike.y;
      const minimumDistance = body.radius + spike.radius;
      const distance = Math.hypot(dx, dy);
      if (distance >= minimumDistance) {
        body.contacts.delete(spike.id);
        return;
      }

      const spikeDistance = Math.hypot(spike.x, spike.y);
      const normalX = distance > 0.001 ? dx / distance : spike.x / spikeDistance;
      const normalY = distance > 0.001 ? dy / distance : spike.y / spikeDistance;
      body.x = spike.x + normalX * minimumDistance;
      body.y = spike.y + normalY * minimumDistance;
      const inwardSpeed = body.vx * normalX + body.vy * normalY;
      if (inwardSpeed < 0) {
        body.vx -= 1.82 * inwardSpeed * normalX;
        body.vy -= 1.82 * inwardSpeed * normalY;
        if (!body.contacts.has(spike.id)) {
          takeDamage(body, CONFIG.spikeDamage, "spike", spike.x, spike.y);
          body.contacts.add(spike.id);
        }
      }
    }

    function resolveBlade(body, blade) {
      if (!body.alive) return;
      const directionX = Math.cos(blade.angle);
      const directionY = Math.sin(blade.angle);
      const halfLength = blade.length / 2;
      const relativeX = body.x - blade.x;
      const relativeY = body.y - blade.y;
      const along = clamp(relativeX * directionX + relativeY * directionY, -halfLength, halfLength);
      const closestX = blade.x + directionX * along;
      const closestY = blade.y + directionY * along;
      const dx = body.x - closestX;
      const dy = body.y - closestY;
      const minimumDistance = body.radius + blade.radius;
      const distance = Math.hypot(dx, dy);
      if (distance >= minimumDistance) {
        return;
      }

      let normalX;
      let normalY;
      if (distance > 0.001) {
        normalX = dx / distance;
        normalY = dy / distance;
      } else {
        const bladeDistance = Math.hypot(blade.x, blade.y);
        normalX = blade.x / bladeDistance;
        normalY = blade.y / bladeDistance;
      }
      body.x = closestX + normalX * minimumDistance;
      body.y = closestY + normalY * minimumDistance;

      const obstacleVx = -blade.omega * (closestY - blade.y);
      const obstacleVy = blade.omega * (closestX - blade.x);
      const relativeVelocityX = body.vx - obstacleVx;
      const relativeVelocityY = body.vy - obstacleVy;
      const inwardSpeed = relativeVelocityX * normalX + relativeVelocityY * normalY;
      if (inwardSpeed < 0) {
        body.vx -= 1.9 * inwardSpeed * normalX;
        body.vy -= 1.9 * inwardSpeed * normalY;
      }
    }

    function collectHealing() {
      for (const pickup of state.healing) {
        if (!pickup.active || pickup.uses >= 3) continue;
        const reach = bodies[0].radius + pickup.radius;
        const candidates = bodies.filter(body =>
          body.alive &&
          body.hp < 100 &&
          distanceSquared(body.x, body.y, pickup.x, pickup.y) <= reach * reach
        );
        if (candidates.length === 0) continue;
        const body = candidates.length === 1
          ? candidates[0]
          : candidates[Math.floor(random() * candidates.length)];
        if (!heal(body, CONFIG.healAmount, pickup.x, pickup.y)) continue;
        pickup.active = false;
        pickup.uses += 1;
        pickup.respawnAt = state.time + CONFIG.healingCooldown;
        break;
      }
    }

    function collectSpeedBoost() {
      for (const boost of state.speedBoosts) {
        if (!boost.active || boost.uses >= 3) continue;
        const reach = bodies[0].radius + boost.radius;
        const candidates = bodies.filter(body =>
          body.alive &&
          body.targetSpeed < CONFIG.maximumSpeed &&
          distanceSquared(body.x, body.y, boost.x, boost.y) <= reach * reach
        );
        if (candidates.length === 0) continue;
        const body = candidates.length === 1
          ? candidates[0]
          : candidates[Math.floor(random() * candidates.length)];
        const previousSpeed = body.targetSpeed;
        body.targetSpeed = CONFIG.maximumSpeed;
        body.speedBoostUntil = state.time + CONFIG.speedBoostDuration;
        maintainSpeed(body);
        body.hitFlash = 0.18;
        body.hitFlashType = "boost";
        boost.active = false;
        boost.uses += 1;
        boost.respawnAt = state.time + CONFIG.speedBoostCooldown;
        emit("boost", body, body.targetSpeed - previousSpeed, boost.x, boost.y);
        break;
      }
    }

    function maintainSpeed(body) {
      const speed = Math.hypot(body.vx, body.vy);
      if (speed <= 0.001) {
        const angle = random() * TAU + (state.startSide < 0 ? Math.PI : 0);
        body.vx = Math.cos(angle) * body.targetSpeed;
        body.vy = Math.sin(angle) * body.targetSpeed;
      } else {
        const scale = body.targetSpeed / speed;
        body.vx *= scale;
        body.vy *= scale;
      }
    }

    function minimumPackingRadius(aliveCount) {
      const count = Math.max(2, aliveCount);
      return radius * (1 + 1 / Math.sin(Math.PI / count));
    }

    function updateBattleRoyalePressure() {
      if (!isBattleRoyale) return;
      const alive = state.bodies.filter(body => body.alive);
      if (alive.length <= 1) return;

      if (state.time >= 30) {
        const packing = minimumPackingRadius(alive.length);
        const target = alive.length === 2 ? packing * 1.01 : packing * 0.9;
        state.softRadius = Math.max(target, state.softRadius - 12 * STEP);
      }

      // Presión final determinista: si la arena ya está cerrada y nadie cae,
      // el país con menos vida recibe daño hasta que la batalla termina.
      if (state.time >= 60 && state.time - state.lastEliminationTime >= 3) {
        const victim = alive.reduce((worst, body) => {
          if (!worst) return body;
          if (body.hp !== worst.hp) return body.hp < worst.hp ? body : worst;
          return body.index < worst.index ? body : worst;
        }, null);
        if (victim) takeDamage(victim, 10, "overtime");
      }
    }

    function spawnEdgeSpikes() {
      if (!isBattleRoyale || state.edgeSpikesSpawned || state.ended) return;
      const aliveCount = state.bodies.reduce(
        (count, body) => count + (body.alive ? 1 : 0),
        0
      );
      if (aliveCount < 2 || aliveCount > CONFIG.edgeSpikeAliveCount) return;

      state.edgeSpikesSpawned = true;
      const baseAngle = random() * TAU;
      const finalDistance = Math.max(spikeRadius * 2, arenaRadius - spikeRadius - 6);
      for (let index = 0; index < 2; index += 1) {
        const edgeAngle = baseAngle + index * Math.PI;
        state.spikes.push({
          id: `spike-edge-${index}`,
          x: Math.cos(edgeAngle) * finalDistance,
          y: Math.sin(edgeAngle) * finalDistance,
          radius: spikeRadius,
          spawnAt: state.time,
          appearDuration: CONFIG.edgeSpikeAppearSeconds,
          activeAt: state.time + CONFIG.edgeSpikeAppearSeconds,
          entryDistance: spikeRadius * 2 + 16,
        });
      }
    }

    function step() {
      if (state.ended) return [];
      state.time += STEP;
      if (!isBattleRoyale) state.time = Math.min(state.time, CONFIG.maximumSeconds);
      state.step += 1;

      for (const pickup of state.healing) {
        if (!pickup.active && pickup.uses < 3 && state.time >= pickup.respawnAt) {
          pickup.active = true;
          pickup.spawned = true;
          pickup.appearAt = state.time;
        }
      }
      for (const boost of state.speedBoosts) {
        if (!boost.active && boost.uses < 3 && state.time >= boost.respawnAt) {
          boost.active = true;
          boost.spawned = true;
          boost.appearAt = state.time;
        }
      }
      for (const body of bodies) {
        if (body.alive && body.speedBoostUntil > 0 && state.time >= body.speedBoostUntil) {
          body.targetSpeed = CONFIG.initialSpeed;
          body.speedBoostUntil = 0;
        }
      }

      for (const blade of blades) {
        blade.angle = (blade.angle + blade.omega * STEP) % TAU;
      }

      for (const body of bodies) {
        if (!body.alive) continue;
        body.hitFlash = Math.max(0, body.hitFlash - STEP);
        body.x += body.vx * STEP;
        body.y += body.vy * STEP;
        keepInsideArena(body);
      }

      resolveBallCollision();
      for (const body of bodies) {
        if (!body.alive) continue;
        for (const spike of spikes) resolveSpike(body, spike);
        for (const blade of blades) resolveBlade(body, blade);
        keepInsideArena(body);
      }
      for (let iteration = 0; iteration < 12; iteration += 1) {
        resolveBallCollision();
        for (const body of bodies) {
          if (body.alive) keepInsideArena(body);
        }
      }
      for (const body of bodies) {
        if (body.alive) maintainSpeed(body);
      }
      collectHealing();
      collectSpeedBoost();
      spawnEdgeSpikes();
      updateBattleRoyalePressure();

      finish();
      if (!state.ended && !isBattleRoyale && state.time >= CONFIG.maximumSeconds) {
        const [a, b] = bodies;
        let loser;
        if (a.hp === b.hp) loser = random() < 0.5 ? a : b;
        else loser = a.hp < b.hp ? a : b;
        takeDamage(loser, loser.hp, "overtime");
        finish();
      }

      return state.events.filter(event => event.time === state.time);
    }

    return {
      state,
      step,
      runToEnd() {
        while (!state.ended) step();
        return state.result;
      },
    };
  }

  return {
    CONFIG,
    STEP,
    create,
  };
});
