import { realpathSync } from 'node:fs';
import { isAbsolute, relative, sep } from 'node:path';
import { privateLibrary, rangeFor } from './vinyl-media.mjs';

export function privateVinylServer(directory, base) {
  const route = base + '__vinyl/';
  return {
    name: 'vinyl-loopback-library',
    configureServer(server) {
      if (!['localhost', '127.0.0.1', '::1', undefined].includes(server.config.server.host)) {
        throw new Error('The private Vinyl Room requires a loopback server.');
      }
      let library = [];
      try {
        const root = realpathSync(directory);
        if (!server.config.server.fs.strict || server.config.server.fs.allow.some(allowed => {
          const path = relative(realpathSync(allowed), root);
          return !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep);
        })) throw new Error('Store Vinyl media outside every Vite-served directory.');
        library = privateLibrary(root);
      }
      catch (error) { server.config.logger.warn('Vinyl Room disabled: ' + error.message); }
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0];
        if (!path?.startsWith(route)) return next();
        response.setHeader('Cache-Control', 'private, no-store');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        const end = status => { response.statusCode = status; response.end(); };
        const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress);
        const host = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(request.headers.host || '');
        const origin = request.headers.origin;
        if (!local || !host || request.headers['sec-fetch-site'] === 'cross-site' ||
            (origin && origin !== 'http://' + request.headers.host && origin !== 'https://' + request.headers.host)) return end(404);
        if (!['GET', 'HEAD'].includes(request.method)) return end(405);

        const relative = path.slice(route.length);
        if (relative === 'library') {
          const json = JSON.stringify(library.map(({ track }) => ({
            ...track, source: route + track.id + '/audio', artUrl: route + track.id + '/artwork',
          })));
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          return response.end(request.method === 'HEAD' ? undefined : json);
        }
        const match = /^([a-z0-9-]+)\/(audio|artwork)$/.exec(relative);
        const item = library.find(({ track }) => track.id === match?.[1]);
        if (!item) return end(404);
        const audio = match[2] === 'audio';
        const bytes = (audio ? item.clip : item.cover).bytes;
        const range = rangeFor(request.headers.range, bytes.length);
        response.setHeader('Accept-Ranges', 'bytes');
        if (!range) {
          response.setHeader('Content-Range', 'bytes */' + bytes.length);
          return end(416);
        }
        const [first, last] = range;
        if (request.headers.range) {
          response.statusCode = 206;
          response.setHeader('Content-Range', 'bytes ' + first + '-' + last + '/' + bytes.length);
        }
        response.setHeader('Content-Type', audio ? 'audio/mpeg' : 'image/webp');
        response.setHeader('Content-Length', last - first + 1);
        return response.end(request.method === 'HEAD' ? undefined : bytes.subarray(first, last + 1));
      });
    },
  };
}
