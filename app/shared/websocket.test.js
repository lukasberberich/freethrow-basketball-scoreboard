import { describe, expect, it } from 'vitest';
import { getWebSocketUrlFor, WEBSOCKET_PATH } from './websocket.js';

describe('getWebSocketUrlFor', () => {
  it('connects to the host and port the page was loaded from', () => {
    expect(getWebSocketUrlFor({ protocol: 'http:', host: 'localhost:3000' })).toBe(
      'ws://localhost:3000' + WEBSOCKET_PATH,
    );
    expect(getWebSocketUrlFor({ protocol: 'http:', host: '192.168.178.20:3100' })).toBe('ws://192.168.178.20:3100/ws');
    expect(getWebSocketUrlFor({ protocol: 'http:', host: '[::1]:3000' })).toBe('ws://[::1]:3000/ws');
  });

  it('keeps the default port out of the URL, like the page', () => {
    expect(getWebSocketUrlFor({ protocol: 'http:', host: 'scoreboard-pc' })).toBe('ws://scoreboard-pc/ws');
  });

  it('goes through the Vite dev server (it proxies the path to the Node server)', () => {
    expect(getWebSocketUrlFor({ protocol: 'http:', host: 'localhost:4200' })).toBe('ws://localhost:4200/ws');
  });

  it('uses wss on an https page', () => {
    expect(getWebSocketUrlFor({ protocol: 'https:', host: 'scoreboard.example' })).toBe('wss://scoreboard.example/ws');
  });
});
