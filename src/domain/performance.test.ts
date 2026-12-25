import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerformanceRecorder } from './performance.ts';
import { validateClip } from './clips.ts';

test('record stop releases held notes and pedal at the last timestamp', () => {
 const r = new PerformanceRecorder();r.start(1000, 100, true);
 r.append({type:'on',midi:60,velocity:0.7},1100);
 const clip=r.stop(1800,'片段一');
 assert.equal(clip.duration,0.8); assert.equal(clip.bpm,100);
 assert.deepEqual(clip.events,[{type:'pedal',down:true,time:0},{type:'on',midi:60,velocity:0.7,time:0.1},{type:'off',midi:60,time:0.8},{type:'pedal',down:false,time:0.8}]);
 assert.equal(validateClip(clip).name,'片段一');
});
test('record timestamps are monotonic and duration includes trailing silence', () => {
 const r=new PerformanceRecorder();r.start(500,80,false);
 r.append({type:'on',midi:60,velocity:0.8},700);r.append({type:'off',midi:60},650);
 const c=r.stop(1500,'take');assert.equal(c.events[1].time,0.2);assert.equal(c.duration,1);
});
test('rejects empty clips, bad note ownership, NaN, unsorted times and oversized durations', () => {
 const good={id:'x',name:'x',bpm:90,duration:1,createdAt:'2026-12-17T00:00:00.000Z',events:[{type:'on',midi:60,velocity:0.8,time:0},{type:'off',midi:60,time:0.7}]};
 assert.doesNotThrow(()=>validateClip(good));
 for(const data of [{...good,events:[]},{...good,duration:NaN},{...good,duration:1801},{...good,events:[{type:'on',midi:109,velocity:0.8,time:0}]},{...good,events:[{type:'off',midi:60,time:0.1}]},{...good,events:[{type:'on',midi:60,velocity:0.8,time:0.9},{type:'off',midi:60,time:0.2}]}])assert.throws(()=>validateClip(data));
});
test('stopped recording cannot accept more events', () => {
 const r=new PerformanceRecorder();r.start(0,90,false);r.append({type:'on',midi:60,velocity:0.6},0);
 const c=r.stop(500,'take');r.append({type:'on',midi:62,velocity:0.6},700);assert.equal(c.events.length,2);
});
