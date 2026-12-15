import assert from 'node:assert/strict'
import {json,read,unpack} from '../lib.mjs'
import {search} from '../search.mjs'

export function checkIndexes(docs,db){
 const idx=name=>json('indexes/'+name+'.json')
 const rel=name=>idx('relations/'+name)
 const entries=Object.entries(docs)
 const cards=entries.filter(([,d])=>d.document_type==='card')
 for(const field of ['id','name','type','category','revision','printed_id','megami']){
  const expected={}
  for(const [key,c] of cards)if(c[field])(expected[c[field]]??=[]).push(key)
  if(field==='megami')for(const [key,c] of cards)if(c.shared_with)(expected[c.shared_with]??=[]).push(key)
  assert.deepEqual(idx('cards/by-'+field.replace('_','-')),expected,field)
 }
 const owners={}
 for(const [key,d] of entries)if(d.category==='cards'&&['note','ruling'].includes(d.document_type)){
  const owner=(d.edition==='saien'?'RE-':'NA-')+d.anchor.slice(1,3)
  ;(owners[owner]??=[]).push(key)
 }
 const sorted=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,v.sort()]))
 assert.deepEqual(sorted(idx('rulings/by-megami')),sorted(owners))
 const groups=idx('rulings/shinmaku/groups'),na=idx('rulings/shinmaku/by-card')
 const resolved=rel('na-card-to-faq-groups')
 assert.deepEqual(Object.keys(na).sort(),Object.keys(resolved).sort())
 for(const [id,orders] of Object.entries(resolved)){
  assert.deepEqual(na[id],orders.flatMap(i=>groups[i].keys))
  for(const k of na[id])assert.equal(docs[k].edition,'shinmaku')
 }
 const edges=rel('document-links'),back=rel('document-backlinks')
 let count=0
 for(const [from,types] of Object.entries(edges)){
  assert(docs[from],from)
  for(const [type,targets] of Object.entries(types)){
   assert.equal(new Set(targets).size,targets.length)
   for(const to of targets){
    assert.equal(docs[to].edition,docs[from].edition)
    assert(back[to][type].includes(from),from)
    count++
   }
  }
 }
 assert.equal(Object.values(back).flatMap(Object.values).flat().length,count)
 for(const [type,file] of [['faq','card-version-to-rulings'],['successor','card-successors'],['reference','na-rule-references']]){
  for(const [k,targets] of Object.entries(rel(file)))assert.deepEqual(edges[k]?.[type]??[],[...new Set(targets)])
 }
 assert(edges['RE-CORE-9-1-3@r001'].reference.includes('RE-CORE-9-4@r001'))
 assert.equal(edges['RE-05-oboro-A2-S-3@r001'].faq.length,2)
 const lines=read('indexes/search/documents.jsonl').trimEnd().split('\n').map(s=>JSON.parse(s))
 assert.equal(lines.length,entries.length)
 const rows=db.prepare('select key,edition,path,title,body from docs order by rowid').all()
 assert.equal(rows.length,lines.length)
 const keys=new Set()
 for(const [i,r] of lines.entries()){
  assert.deepEqual({...rows[i]},r,r.key)
  const d=docs[r.key]
  assert.deepEqual(r,{key:r.key,edition:d.edition,path:d.path,title:d.label,body:unpack(d.path).body.replace(/<[^>]*>/g,' ')},r.key)
  keys.add(r.key)
 }
 assert.equal(keys.size,entries.length)
 const terms=['桜','間','間合','攻撃','オーラ','フレア','斬','問答','リコイルバーン','マグナムカノン','2/2','【','】','"','-','（','）','「斬」','RE-CORE-9-1-3','re-core-9-1-3','BakaFire','"OR"','未収録テスト語_xyz']
 for(const term of terms){
  const fold=s=>[...term].length<3?s:s.toLowerCase()
  const expected=lines.filter(r=>[r.key,r.title,r.body].some(v=>fold(v).includes(fold(term)))).map(r=>r.key)
  const hits=search(term,lines.length+1)
  assert.deepEqual(hits.map(h=>h.key).sort(),expected.sort(),term)
  for(const hit of hits){
   assert.equal(hit.path,docs[hit.key].path)
   assert.equal(hit.title,docs[hit.key].label)
  }
 }
 assert.equal(search('間').length,20)
 assert.throws(()=>search('  '),/検索語/)
 assert.throws(()=>search(),/検索語/)
 assert.deepEqual(new Set(idx('cards/by-name')['斬'].map(k=>docs[k].edition)),new Set(['saien','shinmaku']))
 console.log({edges:count,searchTests:terms.length+3})
}
