import {checksums,files,json,raw,hashFile} from '../lib.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'

const sums=checksums(),sources=json('metadata/sources.json')
assert.deepEqual(files(raw),Object.keys(sums).sort())
assert.deepEqual(sources.map(s=>s.path).sort(),Object.keys(sums).sort())
for(const {path,bytes} of sources){
 assert.equal(fs.statSync(raw+path).size,bytes,path)
 assert.equal(hashFile(raw+path),sums[path],path)
}
console.log({originals:sources.length})
