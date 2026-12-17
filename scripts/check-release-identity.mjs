// Run after npm run build. The actual built Worker must identify itself without
// changing either world payload or letting a private draft become publication.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';

const commit=process.env.GITHUB_SHA||'development';
const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
const world={...snapshot.layout,name:'Owner publication',updatedAt:'2098-01-01T00:00:00.000Z'};
const row={applied_json:JSON.stringify(world),draft_json:'{"name":"Private draft"}',
 revision:214,updated_at:'2098-02-01T00:00:00.000Z'};
const env={DB:{prepare(sql){
 assert.match(sql,/^SELECT /);
 return {all:async()=>({results:sql.includes('FROM world_layout')?[row]:[]})};
}}};
const request=(path,method='GET')=>worker.fetch(new Request('https://example.test'+path,{method}),env);
async function read(path,method){
 const response=await request(path,method);
 assert.equal(response.status,200,path);
 assert.equal(response.headers.get('X-Humans-Remain-Commit'),commit,path);
 assert.equal(response.headers.get('X-Wind-Pass-Version'),'4',path);
 return response;
}
const html=await (await read('/')).text();
assert.equal(html,readFileSync('dist/client/index.html','utf8'));
assert(html.includes(`<meta name="humans-remain-commit" content="${commit}">`));
const applied=await (await read('/api/world-layout')).json();
assert.equal(applied.draft,null);
assert.equal(applied.canEdit,false);
assert.equal(applied.revision,row.revision);
assert.equal(applied.updatedAt,row.updated_at);
const published=await read('/api/published-world');
assert.match(published.headers.get('Access-Control-Expose-Headers'),/X-Humans-Remain-Commit, X-Wind-Pass-Version/i);
const payload=await published.json();
assert.equal(payload.layout.name,world.name);
assert.equal(payload.updatedAt,world.updatedAt);
assert.equal(payload.schemaVersion,1);
assert.deepEqual(payload.layout,applied.applied);
assert(!JSON.stringify(payload).includes('Private draft'));
assert.equal((await read('/api/published-world','HEAD')).body,null);
assert.equal((await request('/api/world-layout','PUT')).status,403);
console.log('Client and Worker release identity, world reads and draft protection passed.',commit);
