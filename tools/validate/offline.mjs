import {files,hashFile,json,digest} from '../lib.mjs'
import {DatabaseSync} from 'node:sqlite'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root=process.cwd()
const generated=['index.md','metadata/documents.json','metadata/verification.json','seasons/index.md']
for(const {id} of json('seasons/registry.json').seasons){
 generated.push('seasons/'+id+'/index.md')
 if(fs.existsSync('seasons/'+id+'/changes.json'))generated.push('seasons/'+id+'/changes.md')
}
function snapshot(){
 const sums={}
 for(const f of [...generated,...files('indexes').map(x=>'indexes/'+x)]){
  if(f.endsWith('.sqlite')){
   const db=new DatabaseSync(f,{readOnly:true})
   try{sums[f]=digest(JSON.stringify(db.prepare('select * from docs order by key').all()))}
   finally{db.close()}
  }else sums[f]=hashFile(f)
 }
 return sums
}
const baseline=snapshot()
for(let i=1;i<=2;i++){
 const dir=fs.mkdtempSync(path.join(root,'.offline-'))
 try{
  for(const f of ['data','seasons','metadata/na-faq.json','tools/lib.mjs','tools/build-index','tools/search.mjs']){
   fs.cpSync(f,path.join(dir,f),{recursive:true,filter:src=>!generated.includes(path.relative(root,src).replaceAll('\\','/'))})
  }
  const run=(script,...args)=>execFileSync(process.execPath,['--permission','--allow-fs-read='+dir,'--allow-fs-write='+dir,script,...args],{cwd:dir,encoding:'utf8'})
  run('tools/build-index/build.mjs')
  assert.match(run('tools/search.mjs','問答'),/問答/)
  process.chdir(dir)
  assert.deepEqual(snapshot(),baseline,'isolated build '+i)
  console.log({build:i,matched:Object.keys(baseline).length})
 }finally{
  process.chdir(root)
  assert.equal(path.dirname(dir),root)
  assert(path.basename(dir).startsWith('.offline-'))
  fs.rmSync(dir,{recursive:true,maxRetries:3})
 }
}
