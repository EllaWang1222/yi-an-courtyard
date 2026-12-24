type Archive={parts:number; bytes:number; compressed:number; chunkSize:number; hashes:string[]}

declare global {
  interface Window {
    courtyardData?: Record<string,unknown>
    courtyardArchive?: Archive
    courtyardChunk?: string
  }
}

const bundleUrl=document.currentScript?.getAttribute('src')
export function assetUrl(path:string) {
  const base=bundleUrl ? new URL(bundleUrl,location.href) : new URL(import.meta.env.BASE_URL,location.href)
  return new URL(path,base).href
}

function readScript(path:string) {
  return new Promise<void>((resolve,reject)=>{
    const script=document.createElement('script')
    script.src=assetUrl(path)
    script.onload=()=>{script.remove();resolve()}
    script.onerror=()=>{script.remove();reject(new Error('无法读取发布文件 '+path))}
    document.head.append(script)
  })
}

export async function loadLocalPayload() {
  if(location.protocol==='file:')await readScript('offline-data.js')
}

async function unpack(stream:ReadableStream<Uint8Array>, bytes:number) {
  const decoder=new DecompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array,Uint8Array>
  const reader=stream.pipeThrough(decoder).getReader()
  const output=new Uint8Array(bytes)
  let offset=0
  try {
    for(;;) {
      const {done,value}=await reader.read()
      if(done)break
      output.set(value,offset)
      offset+=value.length
    }
  } finally { reader.releaseLock() }
  if(offset!==bytes) throw new Error('高清模型文件不完整')
  return output.buffer
}

// Online chunks are data, not executable scripts. Parsing separately avoids
// concurrent writes to the single window.courtyardChunk used by file://.
async function assignment(url:string,key:string,cache:RequestCache){
  const response=await fetch(url,{cache})
  if(!response.ok)throw new Error('HTTP '+response.status)
  const text=(await response.text()).trim()
  const prefix='window.'+key+'='
  if(!text.startsWith(prefix)||!text.endsWith(';'))throw new Error('模型文件格式有误')
  return JSON.parse(text.slice(prefix.length,-1))
}

function decode(chunk:string){
  const native=(Uint8Array as typeof Uint8Array & {fromBase64?:(s:string)=>Uint8Array<ArrayBuffer>}).fromBase64
  if(native)return native.call(Uint8Array,chunk)
  const decoded=atob(chunk)
  const bytes=new Uint8Array(decoded.length)
  for(let i=0;i<bytes.length;i++)bytes[i]=decoded.charCodeAt(i)
  return bytes
}

async function readOnline(archive:Archive,onProgress:(ratio:number)=>void){
  const {parts,compressed,chunkSize,hashes}=archive
  if(parts!==Math.ceil(compressed/chunkSize)||hashes.length!==parts||
    !hashes.every(hash=>/^[a-f0-9]{64}$/.test(hash)))throw new Error('高清模型索引有误')
  let store:Cache|undefined
  try{
    if(window.isSecureContext && crypto.subtle)store=await caches.open('yian-hd-v1:'+new URL(assetUrl('scene/')).pathname)
  }catch{ /* Storage can be unavailable in a private window. */ }
  const urls=hashes.map((hash,i)=>assetUrl('scene/hd-'+i+'.js?v='+hash))
  async function valid(block:Uint8Array<ArrayBuffer>,i:number){
    if(block.length!==Math.min(chunkSize,compressed-i*chunkSize))return false
    if(!crypto.subtle)return true // Plain HTTP preview: no persistent cache.
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',block))
    return Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')===hashes[i]
  }
  async function part(i:number){
    const url=urls[i]
    if(store){
      try{
        const cached=await store.match(url)
        if(cached){
          const bytes=new Uint8Array(await cached.arrayBuffer())
          if(await valid(bytes,i))return bytes
          await store.delete(url)
        }
      }catch{ /* Read failures must not prevent entry. */ }
    }
    for(let attempt=0;;attempt++){
      try{
        const chunk=await assignment(url,'courtyardChunk',attempt?'reload':'default')
        const bytes=decode(chunk)
        if(!await valid(bytes,i))throw new Error('校验失败')
        // Store compressed binary only, never the larger Base64 or GLB.
        if(store)await store.put(url,new Response(bytes)).catch(()=>{store=undefined})
        return bytes
      }catch(error){
        if(attempt===2)throw new Error('高清模型第 '+(i+1)+' 段读取失败：'+String(error))
        await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)))
      }
    }
  }
  // Bound both network concurrency and out-of-order buffering. Only the
  // next contiguous block may enter the existing streaming gzip decoder.
  let loaded=0,next=0
  const pending=new Map<number,Promise<Uint8Array<ArrayBuffer>>>()
  const stream=new ReadableStream<Uint8Array>({
    async pull(controller){
      if(next===parts){controller.close();return}
      for(let i=next;i<Math.min(next+3,parts);i++){
        if(pending.has(i))continue
        const job=part(i).then(bytes=>{
          loaded+=bytes.length
          onProgress(loaded/compressed)
          return bytes
        })
        // A later request can fail before its turn to be awaited.
        job.catch(()=>{})
        pending.set(i,job)
      }
      const block=await pending.get(next)!
      pending.delete(next++)
      controller.enqueue(block)
    }
  })
  const model=await unpack(stream,archive.bytes)
  if(store){
    const cache=store
    void cache.keys().then(keys=>Promise.all(keys.filter(k=>!urls.includes(k.url)).map(k=>cache.delete(k)))).catch(()=>{})
  }
  return model
}

export async function readModel(onProgress:(ratio:number)=>void) {
  if(import.meta.env.DEV && location.protocol!=='file:'){
    const response=await fetch(assetUrl('scene/courtyard-hd.bin'))
    if(!response.ok || !response.body)throw new Error('无法加载高清模型')
    const bytes=Number(response.headers.get('x-model-size'))
    const total=Number(response.headers.get('content-length'))
    let read=0
    return unpack(response.body.pipeThrough(new TransformStream<Uint8Array,Uint8Array>({
      transform(chunk,controller){read+=chunk.length;if(total)onProgress(read/total);controller.enqueue(chunk)}
    })),bytes)
  }
  if(location.protocol!=='file:'){
    const index=await assignment(assetUrl('scene/archive.js'),'courtyardArchive','no-cache')
    if(index.hashes)return readOnline(index,onProgress)
    // A previous Pages release may still be served during a rollout.
    window.courtyardArchive=index
  }else await readScript('scene/archive.js')
  const archive=window.courtyardArchive
  if(!archive)throw new Error('缺少高清模型索引')
  delete window.courtyardArchive
  let index=0
  return unpack(new ReadableStream<Uint8Array>({
    async pull(controller){
      if(index>=archive.parts){controller.close();return}
      await readScript('scene/hd-'+index+'.js')
      const chunk=window.courtyardChunk
      delete window.courtyardChunk
      if(!chunk)throw new Error('缺少高清模型分段')
      const bytes=decode(chunk)
      controller.enqueue(bytes)
      index++
      onProgress(archive.compressed?Math.min(1,index*archive.chunkSize/archive.compressed):index/archive.parts)
    }
  }),archive.bytes)
}

