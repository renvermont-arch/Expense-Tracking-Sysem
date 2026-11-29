import assert from 'node:assert/strict';
import test from 'node:test';

function installStorage() {
  const data = new Map();
  globalThis.localStorage = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
  };
  return data;
}

test('offline queue stores, reads, and counts pending operations', async () => {
  installStorage();
  const { queueGet, queueSet, pendingCount } = await import('../src/offline.js');

  assert.deepEqual(queueGet(), []);
  assert.equal(pendingCount(), 0);

  const operations = [
    { id: -1, kind: 'expense', action: 'create', payload: { item_name: 'Tea' }, scope: 'general' },
  ];
  queueSet(operations);

  assert.deepEqual(queueGet(), operations);
  assert.equal(pendingCount(), 1);
});

test('temporary ids are negative and unique', async () => {
  installStorage();
  const { nextTempId } = await import('../src/offline.js');
  const first = nextTempId();
  const second = nextTempId();

  assert.ok(first < 0);
  assert.ok(second < 0);
  assert.notEqual(first, second);
});

test('legacy unscoped cache migrates into the general book', async () => {
  const data = installStorage();
  const { cacheSet, cacheGet, migrateLegacyScopeData } = await import('../src/offline.js');
  const sessions = [{ id: 7, name: 'Old week' }];

  cacheSet('sessions', sessions);
  cacheSet('expenses:7', [{ id: 3, item_name: 'Rice' }]);
  migrateLegacyScopeData();

  assert.deepEqual(cacheGet('general:sessions'), sessions);
  assert.deepEqual(cacheGet('general:expenses:7'), [{ id: 3, item_name: 'Rice' }]);
  assert.ok(data.has('penny:pwa:cache:general:sessions'));
});
