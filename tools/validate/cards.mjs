import assert from 'node:assert/strict'
import {json,unpack} from '../lib.mjs'
import {search} from '../search.mjs'

export function checkCards(docs,sums,db){
 const cards=Object.entries(docs).filter(([,d])=>d.document_type==='card'&&d.edition==='saien')
 const versions=new Set(cards.map(([k])=>k))
 const idx=name=>json('indexes/'+name+'.json')
 const refs=season=>json('seasons/saien/'+season+'/cards.json')
 const before=refs('1'),after=refs('1-2')
 const seasonKeys=new Set()
 for(const [season,rows,n] of [['1',before,236],['1-2',after,253]]){
  assert.equal(Object.keys(rows).length,n,season)
  const keys=Object.entries(rows).map(([id,r])=>id+'@'+r)
  assert.deepEqual(idx('seasons/saien/'+season+'/cards'),keys)
  for(const k of keys){assert(versions.has(k),k);seasonKeys.add(k)}
 }
 const expected={...before},changes=json('seasons/saien/1-2/changes.json').changes
 const next=idx('relations/card-successors'),previous=idx('relations/card-predecessors')
 assert.equal(changes.filter(x=>x.type==='revision').length,7)
 for(const x of changes){
  if(x.type==='revision'){
   const a=x.previous_id+'@'+x.from,b=x.id+'@'+x.to
   assert.equal(before[x.previous_id],x.from,a)
   assert(next[a].includes(b)&&previous[b].includes(a),a)
   delete expected[x.previous_id]
  }else assert.equal(x.type,'addition')
  assert(!expected[x.id],x.id)
  expected[x.id]=x.to
 }
 assert.deepEqual(expected,after)
 const snapshot=cards.filter(([,d])=>d.source.startsWith('furuyoni_commons_re/furuyoni_re/cards/')&&d.source in sums&&seasonKeys.has(d.id+'@'+d.revision))
 assert.equal(snapshot.length,260)
 assert.equal(new Set(snapshot.map(([,d])=>d.source)).size,260)
 const indexes=Object.fromEntries(['id','name','type','category','megami','printed-id','appendix-id'].map(s=>[s,idx('cards/by-'+s)]))
 const extra=idx('relations/additional-cards')
 const faq=idx('relations/card-version-to-rulings'),reverse=idx('relations/ruling-to-card-versions')
 const byId=idx('relations/card-to-rulings')
 const verification=json('metadata/verification.json')
 const row=db.prepare('SELECT title,body FROM docs WHERE key=?')
 for(const [key,c] of cards){
  const base=c.path.split('/revisions/')[0]
  const identity=json(base+'/identity.json'),source=json(c.path.replace(/card\.md$/,'source.json'))
  assert.equal(identity.id,c.id,key)
  assert(identity.revisions.includes(c.revision),key)
  assert.equal(source.source,c.source,key)
  assert.equal(source.sha256,sums[c.source],key)
  assert(verification[c.verification]?.includes(key),key)
  if(seasonKeys.has(key))assert.equal(c.verification,'verified',key)
  if(c.verification!=='verified')continue
  for(const field of ['name','type','category','megami','id']){
   assert(typeof c[field]==='string'&&c[field].trim()&&indexes[field][c[field]]?.includes(key),key+' '+field)
  }
  if(c.shared_with)assert(indexes.megami[c.shared_with].includes(key),key)
  if(c.appendix_id)assert(indexes['appendix-id'][c.appendix_id].includes(key),key)
  if(c.additional_for)assert(versions.has(c.additional_for+'@'+c.revision)&&extra[c.additional_for].includes(key),key)
  if(c.category==='補助資料'){
   assert.equal(c.printed_id,null,key)
   assert.equal(c.id_basis,'asset',key)
  }else{
   assert.equal(c.id_basis,'image',key)
   if(c.type==='変形')assert.match(c.printed_id,/^TransForm Card (A1-)?\d{2}$/)
   else assert.equal(c.printed_id,c.id,key)
   assert(indexes['printed-id'][c.printed_id].includes(key),key)
  }
  const {body}=unpack(c.path)
  assert(body.startsWith('# '+c.name+'\n')&&!body.includes('未転記'),key)
  const parts=body.split('## カードテキスト\n\n')
  assert.equal(parts.length,2,key)
  const effect=parts[1].replace(/!\[カード画像\]\(image\.png\)\s*$/,'').trim()
  assert(!effect.includes('![')&&body.includes('![カード画像](image.png)'),key)
  const main=effect.replace(/^(このカードは相手の攻撃に対して割り込んで使用できる。|このカードを使うならば、メインフェイズに他に何もできない。)/,'').trim()
  assert.equal(c.effect_empty,!main,key)
  if(c.type.startsWith('攻撃'))assert(c.range&&c.damage?.includes('/'),key)
  if(c.type.startsWith('付与'))assert(c.capacity,key)
  if(c.category==='切札')assert(c.cost,key)
  for(const field of ['range','damage','capacity','cost','printed_id'])if(c[field]!=null){
   assert(typeof c[field]==='string'&&parts[0].includes('　'+c[field]+'\n'),key+' '+field)
  }
  const indexed=row.get(key)
  assert.equal(indexed.title,c.name,key)
  assert.equal(indexed.body,body,key)
  if(after[c.id]===c.revision)assert.deepEqual(faq[key],byId[c.id],key)
  else assert(!faq[key],key)
  for(const hit of faq[key]||[]){
   const target=docs[hit]
   assert.equal(target.edition,c.edition,key)
   assert.equal(target.anchor,c.faq_key,key)
   if(c.id==='RE-05-oboro-A2-S-3'){
    assert.equal(target.anchor,'m05a2s3')
    assert.equal(target.subject,'「朧文書：電子神渉」')
    assert.equal(c.name,'朧文書・電子神渉')
   }else assert(target.subject.replaceAll('Form: ','Form:').includes('「'+c.name.replace('Form: ','Form:')+'」'),key)
   assert(reverse[hit].includes(key),key)
  }
 }
 for(const [hit,keys] of Object.entries(reverse))for(const key of keys)assert(faq[key]?.includes(hit),hit)
 for(const [term,key] of [['リコイルバーン','RE-03-himika-O-N-3@r001'],['マグナムカノン','RE-03-himika-O-N-3@r002'],['世紀の大発見を行う','RE-10-kururu-A1-S-3@r001'],['問答','RE-01-yurina-A2-N-2@r002'],['問答','RE-01-yurina-A2-N-3@r001']]){
  assert(search(term).some(x=>x.key===key),term+' '+key)
 }
 assert(!faq['RE-03-himika-O-N-3@r001']&&faq['RE-03-himika-O-N-3@r002']?.length)
}
