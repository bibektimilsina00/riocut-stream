// Run: npx tsx packages/services/src/moderation.check.ts
import assert from 'node:assert';
import { containsBanned } from './moderation.service';
assert(containsBanned('buy cheap tickets at scamsite', ['scamsite']));
assert(containsBanned('SCAMSITE!', ['scamsite']));
assert(!containsBanned('scamsites are bad', ['scamsite']), 'whole words only');
assert(!containsBanned('anything', []));
assert(containsBanned('a+b', ['a+b']), 'regex chars escaped');
console.log('moderation ok');
