let context: AudioContext | undefined;
export function chime(kind: 'feed' | 'pet' | 'play' | 'sleep' | 'focus') {
  try {
    context ??= new AudioContext();
    void context.resume().catch(() => {});
    const notes = {
      feed: [523, 659, 784],
      pet: [659, 784, 1047],
      play: [392, 523, 659, 784],
      sleep: [523, 392, 330],
      focus: [523, 659, 784, 1047],
    }[kind];
    const start = context.currentTime;
    notes.forEach((frequency, i) => {
      const osc = context!.createOscillator();
      const gain = context!.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start + i * 0.09);
      gain.gain.linearRampToValueAtTime(0.065, start + i * 0.09 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + i * 0.09 + 0.24);
      osc.connect(gain).connect(context!.destination);
      osc.start(start + i * 0.09);
      osc.stop(start + i * 0.09 + 0.25);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    });
  } catch {
    /* The pet also works on systems without an audio device. */
  }
}
