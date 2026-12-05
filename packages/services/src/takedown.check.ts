// Run: DATABASE_URL=postgresql://x@localhost:1/x npx tsx packages/services/src/takedown.check.ts
import assert from 'node:assert';
import { keyForPath, stripBlocked } from './takedown';
assert.equal(keyForPath('/movie/550'), 'movie:550');
assert.equal(keyForPath('/tv/1399/watch'), 'tv:1399');
assert.equal(keyForPath('/match/football/abc'), 'match:football:abc');
assert.equal(keyForPath('/movies'), null);
assert.equal(keyForPath('/movie/550abc'), null);
const keys = new Set(['movie:550', 'tv:1399']);
assert.deepEqual(stripBlocked('movie/popular', { results: [{ id: 550 }, { id: 1 }] }, keys).results, [{ id: 1 }]);
assert.deepEqual(stripBlocked('trending/all/week', { results: [{ id: 550, media_type: 'tv' }, { id: 1399, media_type: 'tv' }] }, keys).results, [{ id: 550, media_type: 'tv' }]);
assert.deepEqual(stripBlocked('movie/1', { id: 1, recommendations: { results: [{ id: 550 }] } }, keys).recommendations, { results: [] });
console.log('takedown ok');
