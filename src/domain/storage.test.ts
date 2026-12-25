import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLibrary, saveLibrary } from './storage.ts';
import { DEMOS } from './demos.ts';
function memory() {
 const data = new Map<string,string>();
 return { getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value);} };
}
test('saved performances roundtrip through the validated library', () => {
 const s=memory();saveLibrary(s,[DEMOS[0]]);assert.equal(loadLibrary(s)[0].events.length,28);
 assert.equal(loadLibrary(s)[0].id,'demo-twinkle');
});
test('corrupt data is reported instead of silently replacing recordings', () => {
 const s=memory();s.setItem('otools-piano:library:v1','{');assert.throws(()=>loadLibrary(s));
 assert.equal(s.getItem('otools-piano:library:v1'),'{');
});
test('storage failures propagate and duplicate clip ids cannot be saved', () => {
 const s={getItem:()=>null,setItem:()=>{throw new Error('quota');}};
 assert.throws(()=>saveLibrary(s,[DEMOS[0]]),/quota/);
 assert.throws(()=>saveLibrary(memory(),[DEMOS[0],DEMOS[0]]),/Duplicate/);
});
