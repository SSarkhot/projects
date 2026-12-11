import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { digest, demoHash, wavDuration } from './vinyl-media.mjs';

const privateHashes = new Set([
  'f667a0b5458ebf5b76c656398471f705eea543839f8579decbe286a68789aefe',
  'ba5a87a7c88e5588412c486ab1ea923245278dfecc741780f8664d48bd12b942',
  '1b19276a21ed3fef7d9b41332a3c932f5a6a87584fca00c6f7ee0e169f32ea71',
  'af82efbfd49a5e0d8c387212174131b940d3ebce42239d3acf7359722a3b8031',
  '92039863d99b133ba99e5a3e308aad82059611efd5570555941949351c1a9a81',
  '4f1a365de53452e675cda9cc391ff89cc3aab4fa7fc7893ecbc5346192c0df23',
]);
const signedMedia = /\.(mp3|wav|ogg|opus|m4a|mp4|aac|flac|aiff|webm|m3u8|zip|7z)$/i;

export function verifyArtifact(path, bytes, published = true) {
  const fail = message => { throw new Error(path + ': ' + message); };
  if (/(^|\/)(vinyl-private|local-audio|local-preview|media-index\.json|scan-receipt\.json|SHA256SUMS\.txt|ORIGINAL_SHA256\.txt)(\/|$)/i.test(path) ||
      privateHashes.has(digest(bytes))) fail('private Vinyl Room material');
  const prefix = bytes.toString('ascii', 0, 12);
  const mp3 = prefix.startsWith('ID3') || (bytes[0] === 255 && (bytes[1] & 0xe6) === 0xe2);
  const wave = prefix.startsWith('RIFF') && prefix.endsWith('WAVE');
  if (mp3 || wave || signedMedia.test(path)) {
    if (!wave || digest(bytes) !== demoHash) fail('media has no public rights approval');
    wavDuration(bytes);
  }
  if (published && (extname(path) === '.map' ||
      (/\.(?:js|css|json|html)$/i.test(path) && /(?:__vinyl\/|sourceMappingURL=|vinyl-private|data:audio\/(?:mpeg|mp3)|audio\/[a-z0-9-]+-preview\.mp3)/i.test(bytes.toString('utf8'))))) {
    fail('private media reference or source map');
  }
}

function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path);
    else verifyArtifact(path.replaceAll('\\', '/'), readFileSync(path));
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const cwd = fileURLToPath(new URL('../', import.meta.url));
  const git = args => execFileSync('git', args, { cwd, maxBuffer: 32_000_000 });
  if (!process.argv.includes('--staged-only')) walk(join(cwd, 'dist'));
  const gitRoot = join(cwd, '..');
  if (statSync(join(gitRoot, '.git'), { throwIfNoEntry: false })) {
    const names = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']).toString('utf8').split('\0').filter(Boolean);
    for (const path of names) verifyArtifact(path, git(['show', ':' + path]), false);
  } else if (process.argv.includes('--staged-only')) {
    throw new Error('Run the staged audit from the Git checkout.');
  }
  console.log('Vinyl Room public artifact and available Git index checks passed.');
}
