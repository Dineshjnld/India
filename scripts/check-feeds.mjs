import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validEvents} from '../web/scout.js';

const read = name => JSON.parse(readFileSync(new URL('../web/' + name, import.meta.url)));
const atlas = read('hackathon-map.json');
assert.equal(validEvents(atlas).length, atlas.events.length, 'Invalid atlas event');
assert.equal(new Set(atlas.events.map(event => event.url)).size, atlas.events.length, 'Duplicate atlas event');
for (const event of atlas.events) {
  assert.ok(event.point === null || (
    Array.isArray(event.point) && event.point.length === 2 &&
    Number.isFinite(event.point[0]) && event.point[0] >= 6 && event.point[0] <= 38 &&
    Number.isFinite(event.point[1]) && event.point[1] >= 67 && event.point[1] <= 98 &&
    event.mode !== 'online'
  ), 'Invalid city point');
}
const desk = read('tech-desk.json');
for (const category of ['Jobs', 'Competitions', 'Research', 'Developer news']) {
  const feed = desk[category];
  assert.ok(Array.isArray(feed?.items), 'Missing category: ' + category);
  assert.ok(Number.isFinite(Date.parse(feed.checked)) || (feed.delayed && feed.items.length === 0));
  for (const item of feed.items) {
    assert.ok(typeof item.title === 'string' && item.title.trim());
    assert.equal(new URL(item.url).protocol, 'https:');
  }
}
console.log('Atlas and technology snapshots passed validation.');
