import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
export const raw='../rawdata/', re='furuyoni.sekiseiro.com/re/', na='bakafire.main.jp/furuyoni/na/'
export const read=f=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n')
export const json=f=>JSON.parse(read(f))
export function files(root){
 return fs.readdirSync(root,{recursive:true,withFileTypes:true}).filter(d=>d.isFile())
 .map(d=>path.relative(root,path.join(d.parentPath,d.name)).replaceAll('\\','/')).sort()
}
export function write(f,s){
 fs.mkdirSync(path.dirname(f),{recursive:true})
 fs.writeFileSync(f,s)
}
export const save=(f,s)=>write(f,JSON.stringify(s,null,2)+'\n')
export const digest=s=>createHash('sha256').update(s).digest('hex')
export function hashFile(f){
 const h=createHash('sha256'), buf=Buffer.allocUnsafe(1024*1024),fd=fs.openSync(f,'r')
 try{for(let n;(n=fs.readSync(fd,buf));)h.update(buf.subarray(0,n))}finally{fs.closeSync(fd)}
 return h.digest('hex')
}
export const link=(base,f,title)=>'['+title.replace(/[\[\]\n]/g,' ')+']('+path.posix.relative(path.posix.dirname(base),f).replaceAll(' ','%20')+')'
export function copy(src,dest){
 fs.mkdirSync(path.dirname(dest),{recursive:true})
 if(!fs.existsSync(dest))fs.copyFileSync(raw+src,dest,fs.constants.COPYFILE_EXCL)
 else assert.equal(hashFile(dest),checksums()[src],dest+' conflicts with source')
}
let hashes
export const checksums=()=>hashes??=json('metadata/checksums.json')
export const unpack=f=>{
 const [,head,body]=read(f).match(/^---\n([\s\S]+?)\n---\n\n([\s\S]*)$/)
 return {meta:Object.fromEntries(head.split('\n').map(l=>{const i=l.indexOf(':');return [l.slice(0,i),JSON.parse(l.slice(i+1))]})),body}
}
export function doc(file,fields,body){
 const meta={revision:'r001',verification:'extracted',...fields}
 assert.ok(checksums()[meta.source],meta.source)
 const out='---\n'+Object.entries(meta).map(([k,v])=>k+': '+JSON.stringify(v)).join('\n')+'\n---\n\n'+body.trim()+'\n'
 if(fs.existsSync(file)){
  const previous=unpack(file).meta
  if(['verified','uncertain'].includes(previous.verification))return
  if(previous.verification==='pending'&&read(file)!==out)throw Error('Check edited file '+file)
 }
 write(file,out)
}
export function localRuleLinks(dir,body){
 return body.replace(/href="\.\.\/(?:(intro|core|append|appendix)\/)?"/g,(_,part)=>
  'href="'+path.posix.relative(dir,'indexes/rules/'+(part||'index')+'.md')+'"')
}
export function revision(dir,fields,body){
 const rev=fields.revision||'r001', kind=fields.document_type
 const f=dir+'/revisions/'+rev+'/'+kind+'.md'
 doc(f,fields,body)
 const identity=dir+'/identity.json'
 const data=fs.existsSync(identity)?json(identity):{id:fields.id,edition:fields.edition,revisions:[]}
 assert.equal(data.id,fields.id)
 if(!data.revisions.includes(rev))data.revisions.push(rev)
 data.revisions.sort()
 save(identity,data)
 write(dir+'/index.md','# '+data.id+'\n\n'+data.revisions.map(r=>'- ['+r+'](revisions/'+r+'/'+kind+'.md)').join('\n')+'\n')
}
