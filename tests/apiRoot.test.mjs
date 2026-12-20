import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const server = readFileSync(new URL('../backend/server.js', import.meta.url), 'utf8');
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
test('API root routes return public status metadata', () => {
  assert.ok(server.includes("app.get('/api',apiRoot)"));
  assert.ok(server.includes("app.get('/api/',apiRoot)"));
  assert.ok(server.includes("name:'University Technology Festival API'"));
  assert.ok(server.includes("health:'/api/health'"));
  assert.ok(server.includes("repository:'https://github.com/rizwajadoon/university-technology-festival'"));
});
test('Vercel routes bare /api and existing API paths to the backend', () => {
  const sources = vercel.rewrites.map((rewrite) => rewrite.source);
  assert.ok(sources.includes('/api'));
  assert.ok(sources.includes('/api/(.*)'));
  assert.ok(sources.indexOf('/api') < sources.indexOf('/api/(.*)'));
});
test('health route remains registered', () => {
  assert.ok(server.includes("app.get('/api/health'"));
});
