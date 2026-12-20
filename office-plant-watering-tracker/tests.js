// Run with: node tests.js
const assert = require('assert');
const {
  isDue,
  daysSince,
  statusText,
  sortPlantsForDisplay,
  markWatered,
  createPlant,
} = require('./logic');

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

const fixedNow = new Date('2026-06-15T12:00:00.000Z');

test('treats a plant with no last watered date as due', () => {
  const plant = createPlant({ id: '1', name: 'Fern', intervalDays: 7 });
  assert.strictEqual(isDue(plant, fixedNow), true);
});

test('is not due before the interval elapses', () => {
  const plant = createPlant({
    id: '2',
    name: 'Cactus',
    intervalDays: 7,
    lastWatered: '2026-06-10T00:00:00.000Z',
  });
  assert.strictEqual(isDue(plant, fixedNow), false);
  assert.strictEqual(daysSince(plant.lastWatered, fixedNow), 5);
});

test('is due on the watering interval day', () => {
  const plant = createPlant({
    id: '3',
    name: 'Monstera',
    intervalDays: 5,
    lastWatered: '2026-06-10T00:00:00.000Z',
  });
  assert.strictEqual(isDue(plant, fixedNow), true);
});

test('status text shows overdue when past interval', () => {
  const plant = createPlant({
    id: '4',
    name: 'Pothos',
    intervalDays: 3,
    lastWatered: '2026-06-10T00:00:00.000Z',
  });
  assert.match(statusText(plant, fixedNow), /Overdue by 2 days/);
});

test('sortPlantsForDisplay lists due plants first', () => {
  const plants = [
    createPlant({ id: 'a', name: 'Zebra', intervalDays: 7, lastWatered: '2026-06-14T00:00:00.000Z' }),
    createPlant({ id: 'b', name: 'Aloe', intervalDays: 14 }),
    createPlant({ id: 'c', name: 'Basil', intervalDays: 2, lastWatered: '2026-06-14T00:00:00.000Z' }),
  ];
  const sorted = sortPlantsForDisplay(plants, fixedNow);
  assert.deepStrictEqual(
    sorted.map((p) => p.id),
    ['b', 'c', 'a']
  );
});

test('markWatered sets lastWatered ISO timestamp', () => {
  const plant = createPlant({ id: '5', name: 'Ivy', intervalDays: 4 });
  const updated = markWatered(plant, fixedNow);
  assert.strictEqual(updated.lastWatered, fixedNow.toISOString());
  assert.strictEqual(isDue(updated, fixedNow), false);
});

(async () => {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log('PASS ' + name);
    } catch (error) {
      failed += 1;
      console.log('FAIL ' + name + ' - ' + error.message);
    }
  }
  console.log(failed ? failed + ' failing' : 'all passing');
  process.exit(failed ? 1 : 0);
})();