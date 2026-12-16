import { describe, expect, it } from 'vitest';
import { isAllowedOrigin } from './security.js';

describe('isAllowedOrigin', () => {
  const options = { ports: [3000, 4200], machineName: 'Scoreboard-PC' };

  it('allows connections without Origin (no browser)', () => {
    expect(isAllowedOrigin(undefined, 'localhost:3000', options)).toBe(true);
    expect(isAllowedOrigin('', 'localhost:3000', options)).toBe(true);
  });

  it('allows the scoreboard pages on localhost, IP addresses and the machine name', () => {
    expect(isAllowedOrigin('http://localhost:3000', 'localhost:3000', options)).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:3000', '127.0.0.1:3000', options)).toBe(true);
    expect(isAllowedOrigin('http://192.168.178.20:3000', '192.168.178.20:3000', options)).toBe(true);
    expect(isAllowedOrigin('http://[::1]:3000', '[::1]:3000', options)).toBe(true);
    expect(isAllowedOrigin('http://scoreboard-pc:3000', 'scoreboard-pc:3000', options)).toBe(true);
    expect(isAllowedOrigin('http://Scoreboard-PC.local:3000', 'scoreboard-pc.local:3000', options)).toBe(true);
  });

  it('allows the Vite dev server when its proxy keeps the Host header', () => {
    expect(isAllowedOrigin('http://localhost:4200', 'localhost:4200', options)).toBe(true);
  });

  it('refuses the Vite dev server when its proxy rewrites the Host header (changeOrigin)', () => {
    expect(isAllowedOrigin('http://localhost:4200', '127.0.0.1:3000', options)).toBe(false);
    expect(isAllowedOrigin('http://localhost:4200', 'localhost:3000', options)).toBe(false);
  });

  it('uses the port given with --port', () => {
    const testOptions = { ports: [3100, 4200], machineName: 'Scoreboard-PC' };
    expect(isAllowedOrigin('http://localhost:3100', 'localhost:3100', testOptions)).toBe(true);
    expect(isAllowedOrigin('http://localhost:3000', 'localhost:3000', testOptions)).toBe(false);
  });

  it('knows the default ports, e.g. --port 80 without a port in the URL', () => {
    const port80 = { ports: [80, 4200], machineName: 'Scoreboard-PC' };
    expect(isAllowedOrigin('http://scoreboard-pc', 'scoreboard-pc', port80)).toBe(true);
    expect(isAllowedOrigin('http://localhost', 'localhost:80', port80)).toBe(true);
    expect(isAllowedOrigin('https://localhost', 'localhost', port80)).toBe(false);
  });

  it('refuses foreign websites', () => {
    expect(isAllowedOrigin('https://example.com', 'localhost:3000', options)).toBe(false);
    expect(isAllowedOrigin('http://example.com:3000', 'localhost:3000', options)).toBe(false);
    expect(isAllowedOrigin('null', 'localhost:3000', options)).toBe(false);
  });

  it('refuses a page on the same host but another port', () => {
    expect(isAllowedOrigin('http://localhost:5173', 'localhost:3000', options)).toBe(false);
    expect(isAllowedOrigin('http://localhost', 'localhost:3000', options)).toBe(false);
    // own port, but not one of ours
    expect(isAllowedOrigin('http://localhost:5173', 'localhost:5173', options)).toBe(false);
  });

  it('refuses a page whose host differs from the WebSocket host', () => {
    expect(isAllowedOrigin('http://192.168.178.20:3000', 'localhost:3000', options)).toBe(false);
    expect(isAllowedOrigin('http://localhost:3000', undefined, options)).toBe(false);
  });

  it('refuses foreign domains pointed at this machine (DNS rebinding)', () => {
    expect(isAllowedOrigin('http://evil.example:3000', 'evil.example:3000', options)).toBe(false);
  });
});
