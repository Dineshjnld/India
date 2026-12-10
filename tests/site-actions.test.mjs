import assert from 'node:assert/strict';
import test from 'node:test';
import {siteAction} from '../web/site-actions.js';

test('a desk request carries the requested category and topic', () => {
  assert.deepEqual(siteAction('Find research on language'), {kind: 'desk', category: 'Research', query: 'language'});
  assert.deepEqual(siteAction('Show tech jobs'), {kind: 'desk', category: 'Jobs', query: ''});
  assert.deepEqual(siteAction('Browse contests'), {kind: 'desk', category: 'Competitions', query: ''});
});
test('project requests clear stale filters and support regional searches', () => {
  assert.deepEqual(siteAction('Find projects about data'), {kind: 'projects', region: 'All regions', query: 'data'});
  assert.deepEqual(siteAction('Find projects in Andhra Pradesh about Telugu'), {kind: 'projects', region: 'Andhra Pradesh', query: 'Telugu'});
});
test('guidance, briefing and navigation have explicit destinations', () => {
  assert.deepEqual(siteAction('Help'), {kind: 'help'});
  assert.deepEqual(siteAction('Brief me'), {kind: 'briefing'});
  assert.deepEqual(siteAction('Open the field guide'), {kind: 'section', id: 'knowledge'});
  assert.deepEqual(siteAction('Go to Hacker News'), {kind: 'section', id: 'news'});
});
test('map requests are left to the map handler', () => {
  for (const query of ['Map Mumbai','Online this week','Find Andhra Pradesh opportunities','Show online hackathons','Map developer hackathon']) {
    assert.equal(siteAction(query), null);
  }
});

test('polite requests can put a topic before the destination', () => {
  assert.deepEqual(siteAction('Could you find Python jobs in Bengaluru?'), {kind:'desk', category:'Jobs', query:'Python Bengaluru'});
  assert.deepEqual(siteAction('Open the project board'), {kind:'projects', region:'All regions', query:''});
  assert.equal(siteAction('Find hackathons for research projects'), null);
});
