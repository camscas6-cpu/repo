"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const BattleSimulation = require("../js/simulation.js");

test("all participants start with identical physical attributes", () => {
  const { state } = BattleSimulation.create(1234);
  const [a, b] = state.bodies;

  assert.deepEqual([a.hp, a.radius, a.mass, a.resistance], [b.hp, b.radius, b.mass, b.resistance]);
  assert.ok(Math.abs(Math.hypot(a.vx, a.vy) - Math.hypot(b.vx, b.vy)) < 1e-9);
  assert.equal(a.hp, 100);
  assert.equal(state.spikes.length, 2);
  assert.equal(state.blades.length, 1);
  assert.equal(state.healing.length, 1);
  assert.equal(state.speedBoosts.length, 1);
  assert.equal(a.radius, 58.5);
  assert.ok(Math.hypot(a.vx, a.vy) > 300);
});

test("a seed reproduces the same simulation result", () => {
  const first = BattleSimulation.create(987654321).runToEnd();
  const second = BattleSimulation.create(987654321).runToEnd();

  assert.deepEqual(first, second);
});

test("1000 seeded battles finish within the target and have no systematic side winner", () => {
  const wins = { A: 0, B: 0 };
  const eventTotals = {};
  let totalDuration = 0;
  let overtimeBattles = 0;

  for (let seed = 1; seed <= 1000; seed += 1) {
    const simulation = BattleSimulation.create(seed);
    const result = simulation.runToEnd();
    const [a, b] = simulation.state.bodies;

    assert.ok(result.duration > 0 && result.duration <= 45);
    assert.equal(result.winner === "A" ? a.hp : b.hp, result.remainingHp);
    assert.equal(result.winner === "A" ? b.hp : a.hp, 0);
    assert.ok(a.hp >= 0 && a.hp <= 100);
    assert.ok(b.hp >= 0 && b.hp <= 100);
    wins[result.winner] += 1;
    totalDuration += result.duration;
    if (result.reason === "overtime") overtimeBattles += 1;
    for (const event of simulation.state.events) {
      eventTotals[event.type] = (eventTotals[event.type] || 0) + 1;
    }
    const impacts = simulation.state.events.filter(
      event => event.type === "collision" && event.side === "A"
    );
    for (let index = 1; index < impacts.length; index += 1) {
      assert.ok(impacts[index].time - impacts[index - 1].time >= 1.5 - BattleSimulation.STEP);
    }
  }

  assert.ok(Math.abs(wins.A - wins.B) <= 100, `A/B wins: ${wins.A}/${wins.B}`);
  assert.ok(totalDuration / 1000 >= 30 && totalDuration / 1000 <= 45);
  assert.ok(overtimeBattles <= 500);
  assert.ok(eventTotals.collision > 1000);
  assert.ok(eventTotals.spike > 1000);
  assert.ok(eventTotals.blade > 1000);
  assert.ok(eventTotals.heal > 0);
  assert.ok(eventTotals.boost > 0);
});

test("mirroring the starting positions does not favor one participant", () => {
  const winsByStartSide = {
    positive: { A: 0, B: 0 },
    negative: { A: 0, B: 0 },
  };

  for (let seed = 1; seed <= 500; seed += 1) {
    const positive = BattleSimulation.create(seed, {
      startAngle: 0.125,
      startSide: 1,
    }).runToEnd();
    const negative = BattleSimulation.create(seed, {
      startAngle: 0.125,
      startSide: -1,
    }).runToEnd();
    winsByStartSide.positive[positive.winner] += 1;
    winsByStartSide.negative[negative.winner] += 1;
  }

  assert.ok(
    Math.abs(winsByStartSide.positive.A - winsByStartSide.negative.A) <= 40,
    JSON.stringify(winsByStartSide)
  );
});

test("participants never leave the arena or remain overlapped during a live simulation", () => {
  for (let seed = 1001; seed <= 1020; seed += 1) {
    const simulation = BattleSimulation.create(seed);
    while (!simulation.state.ended) {
      simulation.step();
      const { bodies, arenaRadius } = simulation.state;
      for (const body of bodies) {
        if (!body.alive) continue;
        assert.ok(Math.hypot(body.x, body.y) <= arenaRadius - body.radius + 0.01);
        assert.ok(Math.hypot(body.vx, body.vy) <= BattleSimulation.CONFIG.maximumSpeed + 0.01);
      }
      if (bodies[0].alive && bodies[1].alive) {
        assert.ok(
          Math.hypot(bodies[0].x - bodies[1].x, bodies[0].y - bodies[1].y) >=
            bodies[0].radius + bodies[1].radius - 0.01
        );
      }
    }
  }
});
