import test from "node:test";
import assert from "node:assert/strict";
import { playAlarmSound, unlockAlarmSound } from "./alarm.js";

let audioContext;

class MockAudioContext {
  state = "suspended";
  currentTime = 0;
  destination = {};
  resumeCount = 0;
  startedOscillators = 0;

  async resume() {
    this.resumeCount += 1;
    this.state = "running";
  }

  createOscillator() {
    return {
      frequency: { setValueAtTime() {} },
      connect() {},
      start: () => { this.startedOscillators += 1; },
      stop() {},
    };
  }

  createGain() {
    return {
      gain: {
        setValueAtTime() {},
        exponentialRampToValueAtTime() {},
      },
      connect() {},
    };
  }
}

test("resumes a suspended audio context and schedules the alarm tone sequence", async () => {
  const originalWindow = globalThis.window;
  globalThis.window = {
    AudioContext: class extends MockAudioContext {
      constructor() {
        super();
        audioContext = this;
      }
    },
  };

  try {
    assert.equal(await unlockAlarmSound(), true);
    audioContext.state = "suspended";
    assert.equal(await playAlarmSound(), true);
    assert.equal(audioContext.resumeCount, 2);
    assert.equal(audioContext.startedOscillators, 4);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
