import net from 'node:net';
import path from 'node:path';

/**
 * File name for an upload folder, taken from a client message: only the base name (no path traversal out of the
 * folder), spaces replaced by `_`. Returns '' for an empty name or a dot file (incl. `.` / `..`): the caller must then
 * neither write nor delete anything.
 */
export function uploadFileName(name) {
  const filename = path.basename(String(name ?? '')).replaceAll(' ', '_');
  if (filename === '' || filename.startsWith('.')) {
    return '';
  }
  return filename;
}

/** Host name of a `Host` header or an origin URL, lower case, IPv6 without brackets; null if it does not parse. */
function hostnameOf(value) {
  try {
    const url = new URL(value.includes('://') ? value : 'http://' + value);
    return { hostname: url.hostname.replace(/^\[|\]$/g, '').toLowerCase(), port: url.port };
  } catch {
    return null;
  }
}

/**
 * Whether a WebSocket connection may be opened. Browsers send the page's origin with every WebSocket handshake; without
 * this check any website open on the scorer's laptop could connect to ws://localhost:8080 and change the game or write
 * and delete uploads.
 *
 * Allowed: no Origin header (no browser), or a page of the scoreboard itself: same host name as the WebSocket's `Host`
 * header (clients connect to ws://<page host>:8080), on one of `ports` (3000 = Node server, 4200 = Vite dev server).
 * The host name must be `localhost`, an IP address or the machine's own name (`machineName`, also with `.local`), so a
 * foreign domain pointed at this machine (DNS rebinding) is refused too.
 */
export function isAllowedOrigin(origin, host, { ports, machineName }) {
  if (origin === undefined || origin === '') {
    return true;
  }
  const page = hostnameOf(origin);
  const socket = hostnameOf(String(host ?? ''));
  if (!page || !socket || page.hostname !== socket.hostname) {
    return false;
  }
  if (!ports.map(String).includes(page.port)) {
    return false;
  }
  const name = String(machineName ?? '').toLowerCase();
  return (
    page.hostname === 'localhost' ||
    net.isIP(page.hostname) !== 0 ||
    (name !== '' && (page.hostname === name || page.hostname === name + '.local'))
  );
}
