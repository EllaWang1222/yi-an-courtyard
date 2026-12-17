import { createReadStream,createWriteStream } from 'node:fs'
import { rename,stat } from 'node:fs/promises'
import { createGzip } from 'node:zlib'
import { pipeline } from 'node:stream/promises'

const full=new URL('../../Exports/yi_an_courtyard.glb',import.meta.url)
const archive=new URL('../../Exports/yi_an_courtyard_hd.glb.gz',import.meta.url)
const temporary=new URL('../../Exports/yi_an_courtyard_hd.glb.gz.tmp',import.meta.url)
await pipeline(createReadStream(full),createGzip({level:5}),createWriteStream(temporary))
await rename(temporary,archive)
console.log('高清无损传输包', (await stat(archive)).size, '字节')

