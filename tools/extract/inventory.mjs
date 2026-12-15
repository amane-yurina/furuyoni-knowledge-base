import {raw,json,files,hashFile,save,write} from '../lib.mjs'
import fs from 'node:fs'
const urls=new Map([...json(raw+'manifest.json'),...json(raw+'offline-files.json')].map(e=>[(e.local_path||e.path).replaceAll('\\','/'),e.final_url||e.url]))
const sources=files(raw).map(path=>({path,bytes:fs.statSync(raw+path).size,url:urls.get(path)??null}))
const sums={}
for(const {path} of sources)sums[path]=hashFile(raw+path)
save('metadata/sources.json',sources)
save('metadata/checksums.json',sums)
console.log({files:sources.length,unique:new Set(Object.values(sums)).size})
