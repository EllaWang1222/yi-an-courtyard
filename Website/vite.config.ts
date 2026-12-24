import { createReadStream, existsSync, statSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { defineConfig } from 'vite'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const root=import.meta.dirname
const template=resolve(root,'src/page.html')
const model=resolve(root,'../Exports/yi_an_courtyard_hd.glb.gz')
const modelSize=()=>statSync(resolve(root,'../Exports/yi_an_courtyard.glb')).size
const dataNames=['interaction_manifest','poetry','rooms','asset_inventory']
const shared=new Map([
  ['scene/courtyard-hd.bin',model],
  ...dataNames.map(name=>['data/'+name+'.json',resolve(root,'../asset_data/'+name+'.json')] as const),
])

function markup(prefix:string) {
  return readFileSync(template,'utf8')
    .replace('src="/cover.png"', 'src="'+prefix+'cover.png"')
    .replace('</head>', '<link rel="stylesheet" href="'+prefix+'courtyard.css">\n</head>')
    .replace('<script type="module" src="/src/main.ts"></script>', '<script defer src="'+prefix+'courtyard.js"></script>')
}

export default defineConfig(({mode})=>({
  base:'./',
  build:{
    emptyOutDir:false,
    lib:{entry:resolve(root,'src/main.ts'),name:'YiAnCourtyard',formats:['iife'],fileName:()=> 'courtyard.js',cssFileName:'courtyard'},
  },
  plugins:[{
    name:'courtyard-assets',
    configureServer(server) {
      server.middlewares.use(async (req,res,next)=>{
        const url=(req.url??'').split('?')[0]
        if(req.method==='GET' && (url==='/' || url==='/index.html')){
          const html=await server.transformIndexHtml(url,readFileSync(template,'utf8'))
          res.setHeader('Content-Type','text/html; charset=utf-8')
          res.end(html)
          return
        }
        const path=shared.get(url.replace(/^\//,''))
        if(!path)return next()
        if(!existsSync(path)){
          res.statusCode=404
          res.end('缺少网站发布文件')
          return
        }
        res.setHeader('Content-Type',path===model?'application/octet-stream':'application/json; charset=utf-8')
        if(path===model)res.setHeader('X-Model-Size',modelSize())
        res.setHeader('Content-Length',statSync(path).size)
        if(req.method==='HEAD'){res.end();return}
        createReadStream(path).on('error',()=>res.destroy()).pipe(res)
      })
    },
    writeBundle(options) {
      const size=mode==='pages'
        ? Number(execFileSync(process.execPath,[resolve(root,'tools/verify-hd-model.mjs'),'--size'],{encoding:'utf8'}))
        : modelSize()
      if(!Number.isSafeInteger(size)||size<12)throw new Error('Invalid GLB size')
      const dist=resolve(options.dir??'dist')
      for(const [key,source] of shared){
        if(source===model)continue
        const target=resolve(dist,key)
        mkdirSync(dirname(target),{recursive:true})
        copyFileSync(source,target)
      }
      const offlineData=Object.fromEntries(dataNames.filter(name=>name!=='asset_inventory').map(name=>[
        name,JSON.parse(readFileSync(shared.get('data/'+name+'.json')!,'utf8')),
      ]))
      writeFileSync(resolve(dist,'offline-data.js'),'window.courtyardData='+JSON.stringify(offlineData)+';\n')
      const bytes=readFileSync(model)
      const scene=resolve(dist,'scene')
      mkdirSync(scene,{recursive:true})
      const chunkSize=6*1024*1024
      const parts=Math.ceil(bytes.length/chunkSize)
      const hashes:string[]=[]
      for(let i=0;i<parts;i++){
        const block=bytes.subarray(i*chunkSize,(i+1)*chunkSize)
        hashes.push(createHash('sha256').update(block).digest('hex'))
        const chunk=block.toString('base64')
        writeFileSync(resolve(scene,'hd-'+i+'.js'),'window.courtyardChunk="'+chunk+'";\n')
      }
      const index={parts,bytes:size,compressed:bytes.length,chunkSize,hashes}
      writeFileSync(resolve(scene,'archive.js'),'window.courtyardArchive='+JSON.stringify(index)+';\n')
      writeFileSync(resolve(dist,'index.html'),markup('./'))
      writeFileSync(resolve(dist,'.nojekyll'),'')
    },
  }],
}))

