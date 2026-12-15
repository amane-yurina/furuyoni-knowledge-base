import {read,json,save,unpack,raw} from '../lib.mjs'
import assert from 'node:assert/strict'

export function seasonData(docs){
 const base='seasons/saien/', dir=base+'1-2/'
 const output={}, current=json(dir+'cards.json')
 const changes=json(dir+'changes.json')
 const print=docs['RE-20261106-PRINT@r001']
 assert.equal(print.versions.length,24)
 assert.deepEqual(new Set(print.versions),new Set(changes.changes.map(c=>c.id+'@'+c.to)))
 const notice=unpack('data/announcements/2026/2026-11-06/announcement.md')
 assert(notice.body.includes('2026年11月6日'))
 const date='2026-11-06'
 const updates=dir+'updates/2026-11-11/'
 const log=json(updates+'update.json')
 assert.equal(log.entry,'2026/11/11 コア9-1-3追加・再演ウツロの項目修正')
 const rules={'RE-CORE-9-1-3':'r001'}
 output[updates+'rules.json']={recorded_on:'2026-11-11',effective_from:null,added:rules,
   corrected_section:'RE-APPEND-11@r001',previous_text:'unavailable',exact_clauses:'unknown'}
 const ban=dir+'restrictions/'+date+'/'
 const body=unpack(ban+'announcement.md').body
 const formats={}
 for(const name of ['完全戦','起源戦','古典戦']){
  assert(new RegExp(name+'の禁止カード\\s+なし').test(body))
  formats[name]={cards:{status:'confirmed',items:[]},megami:{status:'unknown'},pairs:{status:'unknown'}}
 }
 output[ban+'restrictions.json']={source:'RE-20261106-BAN@r001',published_on:date,effective_from:null,formats}
 const appendix=Object.values(docs).filter(d=>d.part==='appendix')
 const components={5:['3-1'],6:['4-1-1'],7:['5-2'],8:['6-1','6-3-1'],9:['7-1'],10:['8-1'],11:['9-2','9-3'],12:['10-1','10-2-1'],13:['11-1'],15:['13-1'],19:['17-1','17-6']}
 const aliases={'RE-02/04--saine/tokoyo-A1-N-1/4':'RE-02/04-saine/tokoyo-A1-N-1/4'}
 for(const c of changes.changes){
  const d=docs[c.id+'@'+c.to]
  assert(d && notice.meta.source===changes.source)
 }
 for(const season of ['1','1-2']){
  const latest=season==='1-2', root=base+season+'/'
  const refs=json(root+'cards.json'), forms=json(root+'megami.json')
  const keys=Object.keys(refs)
  const evidence={}
  for(const id of keys){
   const change=changes.changes.find(c=>latest?c.id===id:c.previous_id===id)
   evidence[id]={revision:refs[id],status:latest&&change?'confirmed':'provisional',
    ...(change?{notice:'RE-20261106@r001',relation:latest?change.type:'previous',published_on:date,...(latest?{pdf_page:1+Math.floor(print.versions.indexOf(id+'@'+refs[id])/9)}:{})}:{})}
  }
  output[root+'coverage.json']={effective_from:null,cards:evidence,
   restrictions:latest?'restrictions/2026-11-06/restrictions.json':'unavailable'}
  output[root+'rules.json']={status:latest?'partial':'unavailable',versions:latest?rules:{},
   evidence:latest?['updates/2026-11-11/update.json']:[],unknown:latest?'その他の条項の適用開始日・改訂前の本文':'当時の総合ルール全文'}
  output[root+'rulings.json']={status:latest?'unknown':'unavailable',versions:{},unknown:'FAQ のシーズン別適用時点'}
  const all=new Set(), result={}
  for(const [owner,ids] of Object.entries(forms)){
   const prefix='RE-'+owner+'-O-'
   const origin=keys.filter(id=>id.startsWith(prefix)&&/-[NS]-\d$/.test(id))
   assert.equal(origin.length,11)
   for(const id of ids){
    const m=docs[id+'@r001'], a=appendix.find(x=>x.title===m.title+'の場合')
    const text=unpack(a.path).body.replace(/\s/g,'')
    const primary=m.form==='origin', form=primary?'o':'a'+m.form.at(-1)
    const number=x=>aliases[x]??x.replace('RE-07-chikage','RE-09-chikage')
    const pairs=[]
    if(primary){
     for(const x of ['N-1','N-7','S-1','S-4'])assert(text.includes(prefix+x))
    }else{
     const [before,after]=text.split('と入れ替え')[0].split('であるカードを、')
     const extract=s=>Array.from(s.matchAll(/「(RE-[^」]+)」/g),m=>m[1])
     const out=extract(before), incoming=extract(after)
     assert.equal(out.length,incoming.length)
     assert(out.length>0)
     out.forEach((x,i)=>{
      const from=number(x), to=number(incoming[i])
      assert(origin.includes(from))
      assert(current[to],to)
      pairs.push({from,to,...(x!==from||incoming[i]!==to?{printed_in_appendix:[x,incoming[i]]}:{})})
     })
    }
    const deck=origin.map(x=>pairs.find(p=>p.from===x)?.to??x)
    const extra=keys.filter(k=>{
     const d=docs[k+'@'+refs[k]]
     return d.megami===owner&&d.form===form&&!/-[NS]-\d$/.test(k)
    })
    const removed=!latest||primary?[]:result[ids[0]].additional.filter(k=>
     (owner==='10-kururu'&&form==='a1')||owner==='12-raira'||(owner==='11-thallya'&&!k.endsWith('_2')))
    if(removed.length)assert(text.includes('取り除'))
    const additional=[...(!latest||primary?[]:result[ids[0]].additional.filter(k=>!removed.includes(k))),...extra.filter(k=>!k.includes('_s_a_'))]
    const sheets=extra.filter(k=>k.includes('_s_a_'))
    const row={status:latest?'provisional':'unknown',...(latest?{appendix:a.id+'@'+a.revision}:{reference_only:a.id+'@'+a.revision}),
     component_rules:(components[Number(owner.slice(0,2))]??[]).map(n=>'RE-APPEND-'+n+'@r001'),
     ...(latest?{replacements:pairs,deck,additional,removed,sheets,copy_counts:Object.fromEntries(additional.map(k=>[k,k==='RE-09-chikage-O-P-4'?2:k==='RE-10-kururu-O-S-3-Ex1'?3:1]))}:{assets_only:keys.filter(k=>{
      const d=docs[k+'@'+refs[k]]
      return (d.megami===owner||d.shared_with===owner)&&d.form===form
     })})}
    for(const k of latest?[...deck,...additional,...sheets]:row.assets_only){assert(refs[k],k);all.add(k)}
    result[id]=row
   }
  }
  assert.equal(all.size,keys.length)
  output[root+'composition.json']=result
 }
 return output
}
if(process.argv[1]?.endsWith('seasons.mjs')){
 const entries=seasonData(json('metadata/documents.json'))
 const changes=json('seasons/saien/1-2/changes.json')
 const article=read(raw+changes.source).split('<article>')[1].split('</article>')[0]
 const docs=json('metadata/documents.json')
 for(const c of changes.changes)assert(article.includes(docs[c.id+'@'+c.to].source.split('/').pop().replace('.png','.webp')),c.id)
 for(const [path,value] of Object.entries(entries))save(path,value)
}
