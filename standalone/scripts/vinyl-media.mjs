import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import catalog from '../packages/ui/vinyl/catalog.json' with { type: 'json' };

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const demoHash = '3ed4cde083caa1088a21e5b43a33414593e15d5fae590119da52c2e7343a6127';

export function mp3Duration(bytes) {
  let offset = 0;
  if (bytes.toString('ascii', 0, 3) === 'ID3') {
    if (bytes.length < 10 || bytes[5] !== 0 || bytes.subarray(6, 10).some(byte => byte > 127)) {
      throw new Error('Unsupported ID3 header');
    }
    offset = 10 + bytes.subarray(6, 10).reduce((size, byte) => size * 128 + byte, 0);
  }
  const rates = [44100, 48000, 32000];
  const mpeg1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const mpeg2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  let sampleRate;
  let samples = 0;
  while (offset + 4 <= bytes.length) {
    const header = bytes.readUInt32BE(offset);
    const version = (header >>> 19) & 3;
    const layer = (header >>> 17) & 3;
    const rate = rates[(header >>> 10) & 3] / (version === 3 ? 1 : version === 2 ? 2 : 4);
    const bitrate = (version === 3 ? mpeg1 : mpeg2)[(header >>> 12) & 15];
    if ((header >>> 21) !== 0x7ff || version === 1 || layer !== 1 || !rate || !bitrate ||
        (sampleRate && sampleRate !== rate)) throw new Error('Invalid Layer III frame');
    sampleRate = rate;
    offset += Math.floor((version === 3 ? 144000 : 72000) * bitrate / rate) + ((header >>> 9) & 1);
    samples += version === 3 ? 1152 : 576;
    if (samples > sampleRate * 30) throw new Error('MP3 exceeds 30 seconds including frame padding');
  }
  if (offset !== bytes.length || !samples) throw new Error('Incomplete MP3 frame data');
  return samples / sampleRate;
}

export function wavDuration(bytes) {
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE' ||
      bytes.readUInt32LE(4) + 8 !== bytes.length) throw new Error('Invalid WAV container');
  let rate, length;
  for (let i = 12; i + 8 <= bytes.length;) {
    const type = bytes.toString('ascii', i, i + 4);
    const size = bytes.readUInt32LE(i + 4);
    if (i + 8 + size > bytes.length) throw new Error('Truncated WAV');
    if (type === 'fmt ' && size >= 16 && bytes.readUInt16LE(i + 8) === 1) rate = bytes.readUInt32LE(i + 16);
    if (type === 'data') length = size;
    i += 8 + size + (size % 2);
  }
  const seconds = length / rate;
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 30) throw new Error('WAV must be at most 30 seconds');
  return seconds;
}

export function rangeFor(header, length) {
  if (!header) return [0, length - 1];
  const parts = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!parts || (!parts[1] && !parts[2])) return null;
  const first = parts[1] ? Number(parts[1]) : Math.max(0, length - Number(parts[2]));
  const last = parts[1] && parts[2] ? Math.min(length - 1, Number(parts[2])) : length - 1;
  return Number.isSafeInteger(first) && Number.isSafeInteger(last) && first <= last ? [first, last] : null;
}

function webp(bytes) {
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP' ||
      bytes.readUInt32LE(4) + 8 !== bytes.length) throw new Error('Invalid WebP container');
  let images = 0;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = bytes.toString('ascii', offset, offset + 4);
    const length = bytes.readUInt32LE(offset + 4);
    if (!['VP8 ', 'VP8L', 'VP8X', 'ALPH'].includes(type) || length === 0) throw new Error('Unexpected WebP chunk');
    if (type === 'VP8 ' || type === 'VP8L') images++;
    offset += 8 + length + (length % 2);
  }
  if (offset !== bytes.length || images !== 1) throw new Error('Invalid still WebP');
}

export function privateLibrary(directory) {
  const root = realpathSync(directory);
  function read(path) {
    const file = join(root, path);
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.size > 2_000_000 || realpathSync(file) !== file) {
      throw new Error('Invalid Vinyl Room file');
    }
    return readFileSync(file);
  }
  const receipt = JSON.parse(read('scan-receipt.json'));
  if (!['Microsoft Defender'].includes(receipt.scanner) || receipt.result !== 'No threats reported' ||
      !Number.isInteger(receipt.signatureAgeDays) || receipt.signatureAgeDays > 1 ||
      !/^[a-f0-9]{64}$/.test(receipt.archiveSha256)) throw new Error('Recorded antivirus scan required');
  const sums = new Map(read('SHA256SUMS.txt').toString('utf8').trim().split(/\r?\n/).map(line => line.split(/ {2}/).reverse()));
  function verified(path) {
    const bytes = read(path);
    const sha256 = digest(bytes);
    if (sha256 !== sums.get(path)) throw new Error('Checksum mismatch for ' + path);
    return { path, sha256, bytes };
  }
  const manifest = JSON.parse(verified('tracks.json').bytes);
  if (!Array.isArray(manifest) || manifest.length !== catalog.length) throw new Error('Unexpected library');
  return catalog.map(track => {
    const entry = manifest.find(item => item.id === track.id);
    const audio = 'audio/' + track.id + '-preview.mp3';
    const artwork = 'artwork/' + track.id + '.webp';
    if (entry?.audio !== audio || entry.artwork !== artwork || entry.preview !== true ||
        entry.publicDistributionApproved !== false || entry.artworkPublicationApproved !== false ||
        ['title', 'artist', 'album', 'accentColor'].some(key => entry[key] !== track[key])) {
      throw new Error('Invalid manifest entry for ' + track.id);
    }
    const clip = verified(audio);
    const cover = verified(artwork);
    const seconds = mp3Duration(clip.bytes);
    webp(cover.bytes);
    if (!(entry.durationSeconds > 0 && entry.durationSeconds <= seconds && seconds - entry.durationSeconds < 0.12)) {
      throw new Error('Preview manifest duration does not match measured media');
    }
    return { track, duration: seconds, clip, cover };
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const root = process.argv[2];
  const library = privateLibrary(root);
  const index = Object.fromEntries(library.map(({ track, duration, clip, cover }) => [
    track.id, { duration, audio: clip.sha256, artwork: cover.sha256 },
  ]));
  writeFileSync(join(root, 'media-index.json'), JSON.stringify(index, null, 2) + '\n');
  for (const item of library) console.log(item.track.id, item.duration.toFixed(6) + ' seconds including frame padding');
}
