import { writeFileSync } from 'node:fs';

const rate = 16_000;
const length = rate * 24;
const output = Buffer.alloc(44 + length * 2);
output.write('RIFF', 0);
output.writeUInt32LE(output.length - 8, 4);
output.write('WAVEfmt ', 8);
output.writeUInt32LE(16, 16);
output.writeUInt16LE(1, 20);
output.writeUInt16LE(1, 22);
output.writeUInt32LE(rate, 24);
output.writeUInt32LE(rate * 2, 28);
output.writeUInt16LE(2, 32);
output.writeUInt16LE(16, 34);
output.write('data', 36);
output.writeUInt32LE(length * 2, 40);

const chords = [[110, 164.81, 220], [98, 146.83, 196], [130.81, 164.81, 261.63], [82.41, 123.47, 246.94]];
const levels = [0.6, 0.26, 0.14];
for (let index = 0; index < length; index++) {
  const time = index / rate;
  const phase = time % 6;
  const chord = chords[Math.floor(time / 6)];
  const envelope = Math.min(phase / 0.35, (6 - phase) / 0.9, 1) * (0.65 + 0.35 * Math.cos(2 * Math.PI * time * 0.5));
  const value = chord.reduce((sum, frequency, voice) => sum + Math.sin(2 * Math.PI * frequency * time) * levels[voice], 0);
  output.writeInt16LE(Math.round(value * envelope * 1800), 44 + index * 2);
}
writeFileSync(new URL('../apps/static/src/test-signal.wav', import.meta.url), output);
