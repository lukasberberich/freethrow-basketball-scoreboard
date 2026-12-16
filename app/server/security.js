import net from 'node:net';

const DEFAULT_PORTS = { 'http:': '80', 'https:': '443', 'ws:': '80', 'wss:': '443' };

/**
 * Host name (lower case, IPv6 without brackets) and port of a `Host` header or an origin URL; null if it does not parse.
 * A missing port is the protocol's default (a `Host` header counts as http), so `http://localhost` is on port 80.
 */
function hostnameOf(value) {
  try {
    const url = new URL(value.includes('://') ? value : 'http://' + value);
    return {
      hostname: url.hostname.replace(/^\[|\]$/g, '').toLowerCase(),
      port: url.port || DEFAULT_PORTS[url.protocol] || '',
    };
  } catch {
    return null;
  }
}

/**
 * Whether a WebSocket connection may be opened. Browsers send the page's origin with every WebSocket handshake; without
 * this check any website open on the scorer's laptop could connect to the scoreboard's WebSocket and change the game or
 * write and delete uploads.
 *
 * Allowed: no Origin header (no browser), or a page of the scoreboard itself: clients connect to the host and port
 * their page came from (shared/websocket.js), so the page must have the same host name and port as the WebSocket's
 * `Host` header, and that port must be one of `ports` (the Node server's, 4200 = Vite dev server, whose proxy must keep
 * the `Host` header, i.e. no `changeOrigin`). The host name must be `localhost`, an IP address or the machine's own name
 * (`machineName`, also with `.local`), so a foreign domain pointed at this machine (DNS rebinding) is refused too.
 */
export function isAllowedOrigin(origin, host, { ports, machineName }) {
  if (origin === undefined || origin === '') {
    return true;
  }
  const page = hostnameOf(origin);
  const socket = hostnameOf(String(host ?? ''));
  if (!page || !socket || page.hostname !== socket.hostname || page.port !== socket.port) {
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
