// Core plant watering logic (used by the browser app and node tests).

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toDateOnly(value) {
  const d = value instanceof Date ? value : new Date(value);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function daysSince(lastWateredIso, now = new Date()) {
  if (!lastWateredIso) return null;
  const last = toDateOnly(lastWateredIso);
  const today = toDateOnly(now);
  return Math.floor((today - last) / MS_PER_DAY);
}

function isDue(plant, now = new Date()) {
  if (!plant || typeof plant.intervalDays !== 'number' || plant.intervalDays < 1) {
    throw new Error('invalid plant');
  }
  if (!plant.lastWatered) return true;
  const elapsed = daysSince(plant.lastWatered, now);
  return elapsed >= plant.intervalDays;
}

function daysUntilDue(plant, now = new Date()) {
  if (!plant.lastWatered) return 0;
  const elapsed = daysSince(plant.lastWatered, now);
  return Math.max(0, plant.intervalDays - elapsed);
}

function statusText(plant, now = new Date()) {
  if (isDue(plant, now)) {
    if (!plant.lastWatered) return 'Never watered';
    const overdue = daysSince(plant.lastWatered, now) - plant.intervalDays;
    return overdue > 0 ? `Overdue by ${overdue} day${overdue === 1 ? '' : 's'}` : 'Due today';
  }
  const left = daysUntilDue(plant, now);
  return `Due in ${left} day${left === 1 ? '' : 's'}`;
}

function sortPlantsForDisplay(plants, now = new Date()) {
  return [...plants].sort((a, b) => {
    const aDue = isDue(a, now) ? 0 : 1;
    const bDue = isDue(b, now) ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
}

function markWatered(plant, when = new Date()) {
  return {
    ...plant,
    lastWatered: when.toISOString(),
  };
}

function createPlant({ id, name, intervalDays, lastWatered = null }) {
  if (!id || !name || !Number.isInteger(intervalDays) || intervalDays < 1) {
    throw new Error('invalid plant fields');
  }
  return { id, name, intervalDays, lastWatered };
}

const api = {
  daysSince,
  isDue,
  daysUntilDue,
  statusText,
  sortPlantsForDisplay,
  markWatered,
  createPlant,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
} else {
  globalThis.PlantLogic = api;
}