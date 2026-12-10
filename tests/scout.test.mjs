import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterEvents,parseRequest,validEvents} from '../web/scout.js';

const now = Date.parse('2026-12-10T10:00:00Z'), day = 86400000;
const event = (name, extra={}) => ({title:name,url:'https://unstop.com/hackathons/'+name,mode:'online',host:'Club',state:'',city:'',point:null,end:new Date(now+day).toISOString(),...extra});
const virtual = event('virtual');
const pune = event('pune',{mode:'offline',city:'Pune',state:'Maharashtra',point:[18.5,73.86]});
const ap = event('local',{mode:'hybrid',city:'Guntur',state:'Andhra Pradesh',point:null});
const expired = event('expired',{end:new Date(now).toISOString()});

test('map requests combine a mode or place, keywords and end window', () => {
  assert.deepEqual(parseRequest('Show online events closing this week'),{mission:'online',query:'',days:7});
  assert.deepEqual(parseRequest('Map Mumbai'),{mission:'all',query:'mumbai',place:'mumbai',days:0});
  assert.deepEqual(parseRequest('Find Andhra Pradesh opportunities'),{mission:'ap',query:'',days:0});
  assert.deepEqual(parseRequest('in-person hackathons near Pune ending within 24 hours'),{mission:'inperson',query:'pune',place:'pune',days:1});
  assert.deepEqual(parseRequest('Find hybrid listings in AP'),{mission:'hybrid',query:'Andhra Pradesh',place:'Andhra Pradesh',days:0});
  assert.equal(parseRequest('Clear all filters').reset,true);
  for (const s of ['', 'Find events near me','Events ending in 5 days','Register me']) assert.ok(parseRequest(s).hint);
});

test('explicit place commands use the published location, while free text includes the organizer', () => {
  const cityEvent = {...pune,city:'Mumbai'}, elsewhere = {...pune,host:'Mumbai Club'};
  const data=[cityEvent,elsewhere];
  assert.deepEqual(filterEvents(data,parseRequest('Map Mumbai'),now).items,[cityEvent]);
  assert.equal(filterEvents(data,{query:'Mumbai'},now).items.length,2);
  assert.equal(filterEvents(data,parseRequest('Map Jaipur'),now).items.length,0);
});

test('temporal and mode filters retain unpinned in-person events and exclude ended events', () => {
  const data = [virtual,pune,ap,expired,event('later',{end:new Date(now+2*day).toISOString()})];
  const find = s => filterEvents(data,s,now).items.map(e=>e.title);
  assert.deepEqual(find({mission:'mapped'}),['pune']);
  assert.deepEqual(find({mission:'inperson'}),['local','pune']);
  assert.deepEqual(find({mission:'online',days:1}),['virtual']);
  assert.deepEqual(find({mission:'all',query:'mAhArAsHtRa club'}),['pune']);
  assert.equal(filterEvents([event('b',{city:'Bangalore'})],{query:'Bengaluru'},now).items.length,1);
});

test('AP returns local matches first and explains online alternatives', () => {
  assert.equal(filterEvents([virtual,ap],{mission:'ap'},now).fallback,false);
  assert.deepEqual(filterEvents([virtual,ap],{mission:'ap'},now).items,[ap]);
  assert.deepEqual(filterEvents([virtual,pune],{mission:'ap'},now).items,[virtual]);
  assert.equal(filterEvents([virtual,pune],{mission:'ap'},now).fallback,true);
  assert.deepEqual(filterEvents([virtual,pune],{mission:'ap',query:'missing'},now).items,[]);
});

test('invalid feed records and coordinates cannot generate links or pins', () => {
  const data={checked:new Date(now).toISOString(),events:[null,virtual,{...ap,point:['1','2']},
    {...pune,point:[91,0]},event('bad',{url:'javascript:1'}),event('bad2',{url:'https://unstop.com.example.org/hackathons/fake'})]};
  const actual=validEvents(data);
  assert.equal(actual.length,3);
  assert.ok(actual.every(e => e.point === null));
  assert.throws(()=>validEvents({checked:'unknown',events:[]}));
});

test('the regional map has Indian state lines and one Indian country feature', () => {
  const map=JSON.parse(readFileSync(new URL('../web/regional-map.json',import.meta.url),'utf8'));
  const boundaries=map.features.filter(f=>f.properties.boundary);
  assert.ok(boundaries.length>20);
  assert.equal(map.features.filter(f=>f.properties.india).length,1);
  for (const {geometry:g} of boundaries) {
    const lines=g.type==='LineString'?[g.coordinates]:g.coordinates;
    for (const line of lines) for (const [lon,lat] of line)
      assert.ok(lon>65 && lon<100 && lat>5 && lat<38);
  }
});
