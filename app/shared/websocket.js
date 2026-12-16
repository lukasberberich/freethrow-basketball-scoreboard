/**
 * The WebSocket runs on the same port as the HTTP server, under this path (server: main.js; Vite dev server: proxy in
 * vite.config.js). One port only, so the server can run on any port (--port) and clients need no second one.
 */
export const WEBSOCKET_PATH = '/ws';

/**
 * WebSocket URL of the server the page was loaded from (host incl. port; also via the Vite dev server, which proxies
 * WEBSOCKET_PATH to the Node server). wss: on an https page, which browsers require (mixed content).
 *
 * @param {{ protocol: string, host: string }} location window.location
 * @returns {string}
 */
export function getWebSocketUrlFor(location) {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${location.host}${WEBSOCKET_PATH}`;
}
