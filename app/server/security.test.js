import { describe, expect, it } from 'vitest';
import { isAllowedOrigin } from './security.js';

describe('isAllowedOrigin', () => {
  const options = { ports: [3000, 4200], machineName: 'Scoreboard-PC' };

  it('allows connections without Origin (no browser)', () => {
    expect(isAllowedOrigin(undefined, 'localhost:8080', options)).toBe(true);
    expect(isAllowedOrigin('', 'localhost:8080', options)).toBe(true);
  });

  it('allows the scoreboard pages on localhost, IP addresses and the machine name', () => {
    expect(isAllowedOrigin('http://localhost:3000', 'localhost:8080', options)).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:3000', '127.0.0.1:8080', options)).toBe(true);
    expect(isAllowedOrigin('http://192.168.178.20:3000', '192.168.178.20:8080', options)).toBe(true);
    expect(isAllowedOrigin('http://[::1]:3000', '[::1]:8080', options)).toBe(true);
    expect(isAllowedOrigin('http://scoreboard-pc:3000', 'scoreboard-pc:8080', options)).toBe(true);
    expect(isAllowedOrigin('http://Scoreboard-PC.local:3000', 'scoreboard-pc.local:8080', options)).toBe(true);
  });

  it('allows the Vite dev server', () => {
    expect(isAllowedOrigin('http://localhost:4200', 'localhost:8080', options)).toBe(true);
  });

  it('refuses foreign websites', () => {
    expect(isAllowedOrigin('https://example.com', 'localhost:8080', options)).toBe(false);
    expect(isAllowedOrigin('http://example.com:3000', 'localhost:8080', options)).toBe(false);
    expect(isAllowedOrigin('null', 'localhost:8080', options)).toBe(false);
  });

  it('refuses a page on the same host but another port', () => {
    expect(isAllowedOrigin('http://localhost:5173', 'localhost:8080', options)).toBe(false);
    expect(isAllowedOrigin('http://localhost', 'localhost:8080', options)).toBe(false);
  });

  it('refuses a page whose host differs from the WebSocket host', () => {
    expect(isAllowedOrigin('http://192.168.178.20:3000', 'localhost:8080', options)).toBe(false);
    expect(isAllowedOrigin('http://localhost:3000', undefined, options)).toBe(false);
  });

  it('refuses foreign domains pointed at this machine (DNS rebinding)', () => {
    expect(isAllowedOrigin('http://evil.example:3000', 'evil.example:8080', options)).toBe(false);
  });
});
