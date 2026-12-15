import {checkIndexes} from './indexes.mjs'
import {checkNA} from './na.mjs'
import {seasonData} from '../normalize/seasons.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import {files,read,json,unpack,checksums,hashFile} from '../lib.mjs'
import {search} from '../search.mjs'
import {checkCards} from './cards.mjs'
import {DatabaseSync} from 'node:sqlite'
const all=new Set(files('.')),docs=json('metadata/documents.json')
const schemas=Object.fromEntries(files('schemas').map(f=>[f.split('.')[0],json('schemas/'+f)]))
function check(type,row){
 const schema=schemas[type]
 if(!schema)return
 for(const field of schema.required){
  const spec=schema.properties[field],value=row[field]
  const actual=value===null?'null':Number.isInteger(value)?'integer':typeof value
  assert([spec.type].flat().includes(actual),JSON.stringify([type,field,row.id,actual]))
  if(spec.enum)assert(spec.enum.includes(value))
  if(spec.const)assert.equal(spec.const,value)
 }
}
const sums=checksums()
for(const source of json('metadata/sources.json')){
 check('source',source)
 assert.match(sums[source.path],/^[0-9a-f]{64}$/)
}
const known=new Set(Object.values(docs).map(d=>d.id))
const counts={}
for(const [key,d] of Object.entries(docs)){
 assert.equal(key,d.id+'@'+d.revision)
 check(d.document_type,d)
 assert(sums[d.source],d.source)
 if(d.parent)assert(known.has(d.parent),d.parent)
 const {meta,body}=unpack(d.path)
 const {path:file,label,...expected}=d
 assert.deepEqual(meta,expected)
 if(d.document_type==='card'){
  const img=path.posix.join(path.posix.dirname(d.path),d.image)
  assert.equal(hashFile(img),sums[d.source],img)
  if(d.verification!=='pending')assert(body.includes('## カードテキスト'))
 }
 if(d.document_type==='ruling')assert(body.includes('## Q')&&body.includes('## A'))
 counts[d.document_type]=(counts[d.document_type]||0)+1
}
const evidence=json('metadata/literature-counts.json')
for(const edition of ['RE','NA']){
 const items=Object.values(docs).filter(d=>d.document_type==='ruling'&&d.id.startsWith(edition+'-'))
 assert.equal(items.length,evidence[edition].qs)
 if(edition==='RE')assert.equal(items.reduce((n,d)=>n+d.answers,0),evidence.RE.as)
 assert.equal(Object.values(docs).filter(d=>d.document_type==='note'&&d.id.startsWith(edition+'-')).length,evidence[edition].notes)
}
for(const part of ['core','append','intro','appendix']){
 assert.equal(Object.values(docs).filter(d=>d.part===part).length,evidence[part])
}
const graph=new Map()
let links=0
for(const f of all){
 if(!f.endsWith('.md'))continue
 const targets=[]
 const source=read(f)
 for(const m of [...source.matchAll(/\[[^\]\n]*\]\(([^)\n]+)\)/g),...source.matchAll(/<(?:a|img)\b[^>]*?\b(?:href|src)=["']([^"']+)/gi)]){
  const dest=path.posix.normalize(path.posix.join(path.posix.dirname(f),decodeURIComponent(m[1].split('#')[0])))
  assert(all.has(dest),f+' -> '+dest)
  targets.push(dest)
  links++
 }
 graph.set(f,targets)
}
const reachable=new Set(['index.md'])
for(const file of reachable)for(const dest of graph.get(file)||[])reachable.add(dest)
for(const d of Object.values(docs))assert(reachable.has(d.path),d.path)
for(const f of all){
 if(f.startsWith('indexes/')||(/^data\//.test(f)&&!f.endsWith('.json')&&!f.endsWith('/index.md')))assert(reachable.has(f),f)
}
const status=json('metadata/verification.json')
assert.equal(Object.values(status).flat().length,Object.keys(docs).length)
for(const name of ['pending','extracted','verified','uncertain','missing']){
 const ids=Object.keys(docs).filter(k=>docs[k].verification===name)
 assert.deepEqual(status[name],ids,name)
 const report=read('indexes/verification.md')
 assert(report.includes('| '+name+' | '+ids.length+' |'),name)
 if(!['verified','extracted'].includes(name))for(const key of ids)assert(report.includes('../'+docs[key].path),key)
}
for(const {id} of json('seasons/registry.json').seasons){
 for(const [k,v] of Object.entries(json('seasons/'+id+'/cards.json')))assert(docs[k+'@'+v],k)
}
for(const [f,expected] of Object.entries(seasonData(docs))){
 const value=json(f)
 assert.deepEqual(value,expected,f)
 if(f.endsWith('coverage.json'))check('season-coverage',value)
 if(value.versions)check('season-references',value)
 if(f.endsWith('1-2/composition.json')){
  const forms=Object.values(value)
  assert.equal(forms.length,35)
  assert.equal(forms.filter(row=>row.deck.includes('RE-02/04-saine/tokoyo-A1-N-1/4')).length,2)
  assert.equal(value['RE-10-kururu-origin'].copy_counts['RE-10-kururu-O-S-3-Ex1'],3)
  assert.equal(value['RE-09-chikage-origin'].copy_counts['RE-09-chikage-O-P-4'],2)
  assert.deepEqual(value['RE-12-raira-another-1'].additional,[])
 }
 if(f.endsWith('1-2/coverage.json'))assert.equal(Object.values(value.cards).filter(c=>c.status==='confirmed').length,24)
 if(f.endsWith('rulings.json')||f.endsWith('/1/rules.json'))assert.deepEqual(value.versions,{})
 if(f.endsWith('composition.json'))for(const row of Object.values(value)){
  for(const key of [row.appendix??row.reference_only,...row.component_rules])assert(docs[key],key)
  if(row.deck)assert.equal(new Set(row.deck).size,11)
 }
 for(const id of Object.keys(value.versions??{}))assert(docs[id+'@'+value.versions[id]],id)
}
const review=json('metadata/source-review.json'), books=json('metadata/book-review.json')
const chapters=json('indexes/rules/book-sections.json')
assert.equal(Object.keys(books).length,60)
assert.equal(Object.keys(chapters).length,60)
assert.equal(Object.keys(review.reviewed).length,301)
assert.equal(Object.values(docs).filter(d=>d.document_type==='component').length,104)
for(const [dest,source] of Object.entries(review.assets)){
 assert.equal(hashFile(dest),sums[source],dest)
 assert(reachable.has(dest),dest)
}
for(const [f,row] of Object.entries(review.reviewed)){
 assert.equal(hashFile(f),row.sha256,f)
 for(const fig of row.figures??[])assert(review.assets[fig.path],fig.path)
}
for(const [key,d] of Object.entries(docs)){
 if(d.document_type==='component')assert.equal(review.assets[path.posix.join(path.posix.dirname(d.path),d.image)],d.source)
 if(!d.id.includes('-BOOK-page-'))continue
 const c=chapters[key],ref=books[d.path]
 assert.equal(c.path,d.path)
 assert.equal(c.page,d.page)
 assert.equal(c.printed_page,[1,d.edition==='saien'?32:28].includes(d.page)?null:d.page-1)
 assert.equal(hashFile(c.image),ref.image_sha256,c.image)
 assert.equal(hashFile(c.path),ref.sha256,c.path)
 assert.doesNotMatch(read(c.path),/\?{3}|�|undefined/)
 assert.match(d.title,/基本ルールブック/)
 if(c.printed_page)assert(c.headings.length,key)
}
for(const season of ['1','1-2'])assert.doesNotMatch(read('seasons/saien/'+season+'/index.md'),/\?{3}|�/)
const db=new DatabaseSync('indexes/search/rules.sqlite',{readOnly:true})
assert.equal(db.prepare('select count(*) as n from docs').get().n,Object.keys(docs).length)
for(const [key,text] of [['RE-BOOK-page-15','開始フェイズそのものは存在'],['NA-BOOK-page-15','メインフェイズからターン'],['RE-RECORD-2026-S1-2','累計点数']]){
 assert(search(text).some(r=>r.key===key+'@r001'),key)
}
checkCards(docs,sums,db)
checkNA(docs,sums,db)
checkIndexes(docs,db)
db.close()
for(const term of ['斬','問答','眼前構築','RE-CORE-9-1-3'])assert(search(term).length,term)
console.log({counts,links,reachable:reachable.size,documents:Object.keys(docs).length})
