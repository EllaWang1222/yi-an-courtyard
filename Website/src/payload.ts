declare global {
  interface Window {
    courtyardData?: Record<string,unknown>
    courtyardArchive?: { parts:number; bytes:number }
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
  await readScript('scene/archive.js')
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
      const decoded=atob(chunk)
      const bytes=new Uint8Array(decoded.length)
      for(let i=0;i<bytes.length;i++)bytes[i]=decoded.charCodeAt(i)
      controller.enqueue(bytes)
      onProgress(++index/archive.parts)
    }
  }),archive.bytes)
}

