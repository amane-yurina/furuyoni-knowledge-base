import assert from 'node:assert/strict'
import {read,json,files,unpack,digest,hashFile} from '../lib.mjs'
export function checkNA(docs,sums,db){
 const rules=json('metadata/na-rules.json'),forward=json('indexes/relations/na-rule-references.json')
 const reverse={}
 assert.equal(rules.pages.length,86)
 for(const [i,sha] of rules.pages.entries()){
  const d=docs['NA-comprehensive-'+(i+1)+'@r001']
  assert.equal(digest(unpack(d.path).body.split('\n').slice(1).join('').replace(/\s/g,'')),sha)
 }
 assert.equal(Object.keys(rules.clauses).length,431)
 for(const [id,sha] of Object.entries(rules.clauses)){
  const key=id+'@r001',d=docs[key]
  assert.equal(digest(unpack(d.path).body),sha,id)
  assert(d.page>=1&&d.page<=d.end_page&&d.end_page<=86,id)
  if(d.rule_number?.includes('-'))assert.equal(d.parent,id.slice(0,id.lastIndexOf('-')))
  assert.deepEqual(forward[key],d.references.map(x=>x+'@r001'))
  for(const k of forward[key]){
   assert.equal(docs[k].document_type,'rule')
   ;(reverse[k]??=[]).push(key)
  }
 }
 const back=json('indexes/relations/na-rule-referenced-by.json')
 assert.equal(Object.keys(back).length,Object.keys(reverse).length)
 for(const [k,v] of Object.entries(reverse))assert.deepEqual(back[k].sort(),v.sort())
 const {groups,entries}=json('metadata/na-faq.json')
 assert.equal(groups.length,498)
 let count=0,questions=0,lists=0
 for(const [order,g] of groups.entries()){
  assert.equal(g.order,order)
  for(const k of [...g.keys,...(g.list?[g.list]:[])]){
   const d=docs[k],e=entries[k]
   assert.equal(d.order,order);assert.equal(d.anchor,g.anchor)
   assert.equal(digest(unpack(d.path).body),e.sha256,k)
   if(e.kind==='list'){lists++;continue}
   if(e.kind==='qa'){assert.equal(d.position,questions++);assert.equal(d.answers,e.answers)}
   assert.equal(e.answer_start,count)
   count+=e.answers
  }
 }
 assert.deepEqual([questions,count,lists],[835,905,295])
 const catalog=json('metadata/na-cards.json'),versions=json('seasons/shinmaku/versions.json')
 const dir='data/references/shinmaku-cards/'
 assert.deepEqual(files(dir),Object.keys(catalog))
 assert.equal(Object.keys(versions).length,498)
 const seen=new Set()
 const byId=json('indexes/cards/by-id.json'),byName=json('indexes/cards/by-name.json')
 const byPrinted=json('indexes/cards/by-printed-id.json')
 const additional=json('indexes/relations/additional-cards.json')
 const lookup=db.prepare('SELECT title,body FROM docs WHERE key=?')
 const transcriptions={}
 const textDir='tools/normalize/na-text/'
 for(const part of files(textDir)){
  for(const [file,t] of Object.entries(json(textDir+part))){
   assert(!transcriptions[file]&&catalog[file]?.path,file)
   transcriptions[file]=t
  }
 }
 for(const [file,row] of Object.entries(catalog)){
  assert.equal(hashFile(dir+file),row.sha,file)
  assert.equal(sums[row.source],row.sha);assert.equal(sums[row.mirror],row.sha)
  if(row.kind!=='card')continue
  const d=docs[row.key]
  if(row.duplicate_of){assert.equal(catalog[row.duplicate_of].key,row.key);assert.equal(catalog[row.duplicate_of].sha,row.sha);continue}
  assert(!seen.has(row.key));seen.add(row.key)
  assert.equal(d.source,row.source)
  assert.equal(hashFile(d.path),row.hash,file)
  assert.equal(d.printed_id,row.printed_id)
  assert(versions[d.id].some(v=>v.key===row.key&&v.file===file))
  const t=transcriptions[file]
  assert.equal(d.verification,'verified',file)
  assert.equal(d.review_method,'visual',file)
  assert.equal(t.verification,d.verification,file)
  for(const [field,value] of Object.entries(t))if(field!=='effect')assert.deepEqual(d[field],value,file)
  const {body}=unpack(d.path)
  assert.equal(body.split('## カードテキスト\n\n')[1].split('![原画像]')[0].trim(),t.effect,file)
  const stored=lookup.get(row.key)
  assert.equal(stored.title,d.name,file)
  assert.equal(stored.body,body.replace(/<[^>]*>/g,' '),file)
  assert(byName[d.name].includes(row.key)&&byId[d.id].includes(row.key),file)
  if(d.printed_id)assert(byPrinted[d.printed_id].includes(row.key),file)
  for(const id of d.additional_sources??(d.additional_for?[d.additional_for]:[])){
   assert(versions[id]&&additional[id].includes(row.key),file)
  }
  assert(d.name&&d.type&&d.category,file)
  if(d.type.startsWith('攻撃'))assert(d.range&&d.damage?.includes('/'),file)
  if(d.type.startsWith('付与'))assert(d.capacity,file)
  if(d.category==='切札')assert(d.cost,file)
 }
 assert.equal(seen.size,646)
 assert.equal(Object.values(versions).flat().length,seen.size)
 const events=json('metadata/na-events.json')
 assert.equal(Object.keys(events).length,11)
 for(const [key,e] of Object.entries(events)){
  const d=docs[key]
  if(d.page===1)assert.equal(hashFile(e.pdf),sums[d.source])
  assert.equal(hashFile(e.image),e.sha256)
  assert.equal(hashFile(d.path),e.hash)
  assert.equal(d.transcription,key.startsWith('NA-event_record-')?'form':'headings')
 }
 const cited=json('indexes/relations/na-rule-to-printed-ids.json')
 const citing=json('indexes/relations/na-printed-id-to-rules.json')
 const unmatched=json('indexes/relations/na-unmatched-printed-ids.json')
 assert.equal(Object.keys(unmatched).length,12)
 for(const [key,numbers] of Object.entries(cited)){
  const compact=unpack(docs[key].path).body.replace(/\s/g,'')
  for(const number of numbers){
   assert(compact.includes('「'+number+'」'),number)
   assert((byPrinted[number]?citing:unmatched)[number].includes(key),number)
  }
 }
 for(const [id,refs] of Object.entries({...citing,...unmatched}))for(const key of refs)assert(cited[key].includes(id))
 const byCard=json('indexes/relations/na-card-to-faq-groups.json')
 const byGroup=json('indexes/relations/na-faq-group-to-card.json')
 const unresolved=json('indexes/relations/na-faq-unresolved.json')
 assert.equal(Object.keys(byGroup).length,440)
 assert.equal(Object.keys(unresolved).length,7)
 for(const g of groups.filter(g=>g.card_anchor)){
  const ids=unresolved[g.order]?.candidates??[byGroup[g.order]]
  assert.equal(ids.length,byGroup[g.order]?1:2)
  const owner='NA-'+g.card_anchor.slice(1,3)+'-'
  for(const id of ids)assert(versions[id].some(({key})=>{
   const d=docs[key]
   return (d.megami.startsWith(owner)||d.shared_with?.startsWith(owner))&&
    g.subject.replaceAll('&#x27;',"'").replace('Form: ','Form:')==='「'+d.name.replace('Form: ','Form:')+'」'
  }),g.subject)
 }
 for(const [id,positions] of Object.entries(byCard)){
  assert(versions[id])
  for(const pos of positions)assert.equal(byGroup[pos],id)
 }
 for(const [pos,id] of Object.entries(byGroup))assert(byCard[id].includes(+pos))
 const errata=json('indexes/relations/na-errata.json')
 assert.equal(Object.keys(errata).length,6)
 assert.equal(errata['幽玄の空'].printed_id,'NA-04-tokoyo-O-S-1')
 assert.deepEqual(errata['錬成攻撃'].matching_names,['NA-08-hagane-A1-S-1-Ex1@r001'])
 const coverage=json('seasons/shinmaku/coverage.json')
 const origins=json('seasons/shinmaku/origins.json')
 const source=unpack(docs[origins.source].path).body.replace(/\s/g,'')
 assert(source.includes(origins.period+'に使用できるメガミは以下の通りです。'+origins.megami.join('、')))
 assert.equal(origins.megami.length,14)
 assert.equal(origins.list.period,null)
 assert.deepEqual(origins.list.headings,origins.list.sources.flatMap(k=>unpack(docs[k].path).body.split('\n\n')[1].split(/\s+/)))
 assert.deepEqual(origins.list_only,origins.list.headings.filter(x=>!origins.megami.includes(x)))
 assert.deepEqual(origins.regulation_only,origins.megami.filter(x=>!origins.list.headings.includes(x)))
 assert.equal(hashFile('seasons/shinmaku/commons.txt'),sums['furuyoni_commons_na/readme.txt'])
 assert.equal(coverage.length,15)
 for(const r of coverage)assert.deepEqual(r.filename_only,Object.values(catalog).filter(c=>c.tag===r.season).map(c=>c.key))
 const history=json('seasons/shinmaku/history.json')
 assert.equal(history.length,60)
 for(const entry of history){
  const source=entry.source==='commons.txt'?read('seasons/shinmaku/commons.txt'):unpack(docs[entry.source].path).body
  assert(source.includes(entry.date+' '+entry.text),entry.date)
 }
 for(const r of coverage)assert.deepEqual(r.history,history.filter(x=>x.season===r.season))
 const appendix=json('seasons/shinmaku/appendix.json')
 assert.equal(appendix.length,52)
 const section=unpack(docs['NA-APPENDIX-1@r001'].path).body.replace(/\s/g,'')
 assert(section.endsWith(appendix.map(x=>x.heading+x.text).join('').replace(/\s/g,'')))
}
