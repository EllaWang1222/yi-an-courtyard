import {readFileSync,readdirSync,statSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {verify,expected} from './verify-hd-model.mjs'

const root=resolve(import.meta.dirname,'../dist')
const read=file=>readFileSync(resolve(root,file),'utf8')
function assignment(file,key){
  const text=read(file).trim(),prefix='window.'+key+'='
  assert.ok(text.startsWith(prefix)&&text.endsWith(';'),file)
  return JSON.parse(text.slice(prefix.length,-1))
}
const {parts,bytes,compressed,chunkSize,hashes:partHashes}=assignment('scene/archive.js','courtyardArchive')
assert.equal(compressed,expected.compressed)
assert.equal(chunkSize,expected.chunk)
assert.equal(partHashes.length,parts)
assert.equal(bytes,expected.bytes)
assert.equal(parts,Math.ceil(expected.compressed/expected.chunk))
const chunks=Array.from({length:parts},(_,i)=>'scene/hd-'+i+'.js')
function* decoded(){
  for(const [i,path] of chunks.entries()){
    const text=assignment(path,'courtyardChunk')
    const block=Buffer.from(text,'base64')
    assert.equal(createHash('sha256').update(block).digest('hex'),partHashes[i],path)
    assert.equal(block.length,Math.min(expected.chunk,expected.compressed-i*expected.chunk))
    assert.ok(block.toString('base64')===text,path)
    yield block
  }
}
const hashes=await verify(decoded)
const files=['index.html','.nojekyll','courtyard.js','courtyard.css','cover.png','offline-data.js','scene/archive.js',...chunks]
const offline=assignment('offline-data.js','courtyardData')
for(const name of ['poetry','rooms','interaction_manifest','asset_inventory']){
  const file='data/'+name+'.json'
  files.push(file)
  const text=read(file)
  assert.ok(text===read('../../asset_data/'+name+'.json'),file)
  const obj=JSON.parse(text)
  // Match Vite's JSON serialization, which normalizes negative zero.
  if(name!=='asset_inventory')assert.ok(JSON.stringify(offline[name])===JSON.stringify(obj),name)
}
const html=read('index.html')
for(const file of ['cover.png','courtyard.css','courtyard.js'])assert.ok(html.includes('"./'+file+'"'),file)
assert.ok(!html.includes('/src/'))
assert.ok(readFileSync(resolve(root,'cover.png')).equals(readFileSync(resolve(root,'../public/cover.png'))))
const actual=readdirSync(root,{recursive:true}).filter(f=>statSync(resolve(root,f)).isFile()).map(f=>f.replaceAll('\\','/'))
assert.deepEqual(actual.sort(),files.sort(),'Unexpected files or missing assets in dist')
const size=f=>statSync(resolve(root,f)).size
const total=list=>list.reduce((s,f)=>s+size(f),0)
assert.ok(files.every(f=>f==='.nojekyll'||size(f)>0))
assert.ok(total(files)<1_000_000_000)
console.log({parts,...hashes,files:files.length,total:total(files),max:Math.max(...files.map(size)),chunkScripts:total(chunks)})
