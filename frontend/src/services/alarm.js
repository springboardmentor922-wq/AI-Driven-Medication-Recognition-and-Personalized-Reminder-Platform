let audioContext;

export async function unlockAlarmSound() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return false;
  if (!audioContext || audioContext.state === "closed") audioContext = new AudioContextClass();
  await audioContext.resume();
  return audioContext.state === "running";
}

export async function playAlarmSound() {
  if (!audioContext || audioContext.state === "closed") return false;
  if (audioContext.state !== "running") await audioContext.resume();
  if (audioContext.state !== "running") return false;

  const now = audioContext.currentTime;
  for (const [frequency, offset] of [[880, 0], [660, 0.32], [880, 0.64], [660, 0.96]]) {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(frequency, now + offset);
    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.45, now + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.3);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now + offset);
    oscillator.stop(now + offset + 0.3);
  }
  return true;
}
