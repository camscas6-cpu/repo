"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadSounds(enabled = true) {
  const frequencies = [];
  const audio = {
    currentTime: 0,
    destination: {},
    state: "running",
    createOscillator() {
      return {
        connect() {},
        frequency: {
          setValueAtTime(frequency) {
            frequencies.push(frequency);
          },
        },
        start() {},
        stop() {},
      };
    },
    createGain() {
      return {
        connect() {},
        gain: {
          exponentialRampToValueAtTime() {},
          setValueAtTime() {},
        },
      };
    },
  };
  const context = vm.createContext({
    console,
    localStorage: {
      getItem: () => String(enabled),
      setItem() {},
    },
    window: {
      AudioContext: function AudioContext() {
        return audio;
      },
    },
  });

  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "..", "js", "sonidos.js"), "utf8"),
    context,
    { filename: "sonidos.js" }
  );

  return { frequencies, sonidos: context.window.Sonidos };
}

test("countdown plays the three ascending tones and the final start chord", () => {
  const { frequencies, sonidos } = loadSounds();

  for (let paso = 0; paso <= 3; paso += 1) {
    sonidos.reproducirCuentaAtras(paso);
  }

  assert.deepEqual(frequencies, [523.25, 659.25, 783.99, 1046.5, 1318.51]);
});

test("countdown sound respects the disabled sound preference", () => {
  const { frequencies, sonidos } = loadSounds(false);

  for (let paso = 0; paso <= 3; paso += 1) {
    sonidos.reproducirCuentaAtras(paso);
  }

  assert.deepEqual(frequencies, []);
});
