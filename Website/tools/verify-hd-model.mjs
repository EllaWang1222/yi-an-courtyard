import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {createGunzip} from 'node:zlib'
import {pipeline} from 'node:stream/promises'
import {Writable} from 'node:stream'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

export const expected={
  gzip:'ff3fb473fcb8ade6f30aa4819460e016515874b5b5b0026f41f767f740d9e66a',
  glb:'29dfb4f40368db1f51d783e0a9e1d488b5e27e5942056e656bf31d471a031976',
  compressed:151498413,bytes:243245612,chunk:6*1024*1024
}
export const model=new URL('../../Exports/yi_an_courtyard_hd.glb.gz',import.meta.url)
export async function verify(source){
  const gzip=createHash('sha256')
  let compressed=0
  for await(const buf of source()){
    compressed+=buf.length
    assert.ok(compressed<=expected.compressed)
    gzip.update(buf)
  }
  assert.equal(compressed,expected.compressed)
  const gzipHash=gzip.digest('hex')
  assert.equal(gzipHash,expected.gzip,'GZIP SHA-256 mismatch')
  const glb=createHash('sha256'),header=Buffer.alloc(12)
  let bytes=0
  await pipeline(source(),createGunzip(),new Writable({
    write(buf,encoding,done){
      if(bytes<12)buf.copy(header,bytes,0,12-bytes)
      bytes+=buf.length
      if(bytes>expected.bytes)return done(new Error('Unexpected GLB length'))
      glb.update(buf)
      done()
    }
  }))
  assert.equal(header.readUInt32LE(0),0x46546c67,'GLB magic')
  assert.equal(header.readUInt32LE(4),2,'GLB version')
  assert.equal(header.readUInt32LE(8),bytes,'GLB declared length')
  assert.equal(bytes,expected.bytes)
  const glbHash=glb.digest('hex')
  assert.equal(glbHash,expected.glb,'GLB SHA-256 mismatch')
  return {compressed,gzipHash,bytes,glbHash}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=await verify(()=>createReadStream(model))
  console.log(process.argv.includes('--size')?result.bytes:result)
}
