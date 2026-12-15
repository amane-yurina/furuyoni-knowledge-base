import {files,read,unpack,write,json,save,link} from '../lib.mjs'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const all=files('data')
const inputs=[...all.map(f=>'data/'+f),...files('seasons').map(f=>'seasons/'+f)].filter(f=>f.endsWith('.md')&&!/\/(index|changes)\.md$/.test(f))
const docs=inputs.map(path=>{
 const {meta:m,body}=unpack(path)
 const key=m.id+'@'+m.revision
 const title=m.title||m.name||m.reference_name||m.subject||m.id
 const preview=m.document_type==='ruling'?' ｜ '+body.split('## Q\n\n')[1].split('## A')[0].trim().slice(0,55):''
 return {...m,path,key,label:title+preview,text:body.replace(/<[^>]*>/g,' ')}
})
const group=(rows,field)=>{
 const out=Object.create(null)
 for(const d of rows){
  const k=typeof field==='string'?d[field]:field(d)
  if(k)(out[k]??=[]).push(d.key)
 }
 return out
}
const keys=Object.fromEntries(docs.map(d=>[d.key,d]))
assert.equal(Object.keys(keys).length,docs.length)
save('metadata/documents.json',Object.fromEntries(docs.map(({key,text,...m})=>[key,m])))
const status=group(docs,'verification')
for(const name of ['verified','extracted','pending','uncertain','missing'])status[name]??=[]
save('metadata/verification.json',status)
const cards=docs.filter(d=>d.document_type==='card')
const rules=docs.filter(d=>d.document_type==='rule').sort((a,b)=>a.order-b.order)
const faq=docs.filter(d=>['ruling','note'].includes(d.document_type)).sort((a,b)=>a.order-b.order||(a.position??-1)-(b.position??-1))
const megami=docs.filter(d=>d.document_type==='megami')
const root='indexes/'
const output=(k,v)=>save(root+k+'.json',v)
const names=group(cards,d=>d.name||d.reference_name)
for(const field of ['id','type','revision','category'])output('cards/by-'+field,group(cards,field))
const owners=group(cards,'megami')
for(const c of cards)if(c.shared_with)(owners[c.shared_with]??=[]).push(c.key)
output('cards/by-megami',owners)
output('cards/by-printed-id',group(cards,'printed_id'))
output('cards/by-appendix-id',group(cards,'appendix_id'))
const additional=group(cards,'additional_for')
for(const c of cards)for(const source of c.additional_sources??[]){
 (additional[source]??=[]).push(c.key)
}
output('relations/additional-cards',additional)
output('cards/by-name',names)
const naFaq=json('metadata/na-faq.json')
output('rulings/shinmaku/groups',naFaq.groups)
// Heading matches identify the card name, never the revision to which a ruling applied.
const naHeadings={},naSubjects={},naOwners={},naAmbiguous={}
for(const g of naFaq.groups){
 if(!g.card_anchor)continue
 const owner='NA-'+g.card_anchor.slice(1,3)+'-'
 ;(naOwners[owner.slice(0,-1)]??=[]).push(g.order)
 const ids=new Set(cards.filter(c=>c.edition==='shinmaku'&&c.name&&
  (c.megami.startsWith(owner)||c.shared_with?.startsWith(owner))&&g.subject.replaceAll('&#x27;',"'").replace('Form: ','Form:')==='「'+c.name.replace('Form: ','Form:')+'」').map(c=>c.id))
 if(ids.size!==1){
  naAmbiguous[g.order]={subject:g.subject,candidates:[...ids]}
  continue
 }
 const [id]=ids
 ;(naHeadings[id]??=[]).push(g.order)
 naSubjects[g.order]=id
}
output('relations/na-card-to-faq-groups',naHeadings)
output('relations/na-faq-group-to-card',naSubjects)
output('relations/na-faq-unresolved',naAmbiguous)
output('rulings/shinmaku/by-owner-number',naOwners)
const naRules=rules.filter(d=>d.edition==='shinmaku')
const errata=naRules.find(d=>d.id==='NA-APPENDIX-2')
const corrections={}
for(const m of errata.text.matchAll(/^「([^「」\n]+)」$/gm)){
 const name=m[1]
 if(name.startsWith('NA-'))continue
 const printed_id=errata.text.slice(m.index).split('\n\n')[0].match(/「(NA-[^」]+)」/)?.[1]??null
 corrections[name]={source:errata.key,printed_id,matching_names:cards.filter(c=>c.edition==='shinmaku'&&c.name===name).map(c=>c.key)}
}
output('relations/na-errata',corrections)
const forward={},back={}
for(const d of naRules){
 forward[d.key]=d.references.map(id=>id+'@r001')
 for(const k of forward[d.key])(back[k]??=[]).push(d.key)
}
output('relations/na-rule-references',forward)
output('relations/na-rule-referenced-by',back)
// Literal printed numbers only. Keep mismatches and range endpoints as printed.
const naPrinted=group(cards.filter(c=>c.edition==='shinmaku'),'printed_id')
const cited={},citing={},unmatched={}
for(const d of naRules){
 const body=d.text.replace(/\s/g,'')
 const numbers=new Set([...body.matchAll(/「(NA-[^」]+)」/g)].map(m=>m[1]))
 if(!numbers.size)continue
 cited[d.key]=[...numbers]
 for(const number of numbers){
  if(naPrinted[number])(citing[number]??=[]).push(d.key)
  else (unmatched[number]??=[]).push(d.key)
 }
}
output('relations/na-rule-to-printed-ids',cited)
output('relations/na-printed-id-to-rules',citing)
output('relations/na-unmatched-printed-ids',unmatched)
output('rules/hierarchy',group(rules,'parent'))
output('rules/by-number',group(rules,d=>d.rule_number&&d.part+':'+d.rule_number))
output('rulings/by-category',group(faq,d=>d.edition+':'+d.category))
output('rulings/by-anchor',group(faq,d=>d.edition+':'+d.anchor))
output('relations/revisions',group(docs,'id'))
const rel={},byVersion={},reverse={},mentions={},numbers={},topics={}
const current=json('seasons/saien/1-2/cards.json')
// The official heading links to /re/cardlist/#m05a2s3. Keep both spellings in the documents.
const heading=s=>s.replaceAll('Form: ','Form:').replace('「朧文書：電子神渉」','「朧文書・電子神渉」')
for(const c of cards){
 const name=c.name||c.reference_name
 if(!name||!c.faq_key||current[c.id]!==c.revision)continue
 const hits=faq.filter(d=>d.edition===c.edition&&d.category==='cards'&&d.anchor===c.faq_key&&
  d.subject&&heading(d.subject).includes('「'+heading(name)+'」')).map(d=>d.key)
 if(!hits.length)continue
 rel[c.id]=byVersion[c.key]=hits
 for(const k of hits)(reverse[k]??=[]).push(c.key)
}
output('relations/card-version-to-rulings',byVersion)
output('relations/ruling-to-card-versions',reverse)
for(const d of docs){
 if(d.document_type==='reference')continue
 for(const name of new Set([...d.text.matchAll(/「([^」\n]+)」/g)].map(x=>x[1]))){
  if(Object.hasOwn(names,name))(mentions[name]??=[]).push(d.key)
 }
 for(const n of new Set(d.text.match(/(?<![\d-])\d+(?:-\d+)+(?![\d-])/g)||[]))(numbers[n]??=[]).push(d.key)
 for(const word of new Set([...d.text.matchAll(/[《【]([^》】\n]{1,24})[》】]/g)].map(x=>x[1])))(topics[word]??=[]).push(d.key)
}
output('relations/card-to-rulings',rel)
output('rulings/by-card',rel)
output('relations/card-mentions',mentions)
output('relations/rule-mentions',numbers)
output('keywords/terms',topics)
const faqByOwner={}
for(const d of faq.filter(d=>d.category==='cards')){
 const number=d.anchor.match(/^m(\d\d)/)?.[1]
 if(number)(faqByOwner[d.id.slice(0,2)+'-'+number]??=[]).push(d.key)
}
output('rulings/by-megami',faqByOwner)
const naByCard={}
for(const [id,orders] of Object.entries(naHeadings)){
 naByCard[id]=orders.flatMap(i=>naFaq.groups[i].keys)
}
output('rulings/shinmaku/by-card',naByCard)
const md=(f,title,content)=>write(f,'# '+title+'\n\n'+content.trim()+'\n')
const list=(f,rows)=>rows.map(d=>'- '+link(f,d.path,d.label+' · '+d.key)+(d.verification==='pending'?' （未転記）':'')).join('\n')
const page=(name,title,rows)=>{
 const f=root+name+'.md'
 md(f,title,list(f,rows))
 return f
}
const section=(f,title,entries)=>'## '+title+'\n\n'+entries.map(([path,label])=>'- '+link(f,path,label)).join('\n')+'\n\n'
const main='index.md'
let top='日本語原文・開発用資料。画像の未転記箇所と過去版の欠落は [進捗](PROGRESS.md) を参照。図記号の原表記はカード画像を参照。\n\n'
const review='indexes/cards/verification.md'
const reviewRows=Object.entries(Object.groupBy(cards,c=>c.megami)).map(([owner,rows])=>{
 const count=s=>rows.filter(c=>c.verification===s).length
 return '| '+[owner,rows.length,rows.length-count('pending')-count('missing'),count('verified'),count('uncertain'),count('pending'),count('missing')].join(' | ')+' |'
})
md(review,'カードの照合状況','共有カードは保存先で一度だけ集計。\n\n| メガミ | 全版 | 転記 | 照合済 | 判読保留 | 未転記 | 未取得 |\n|---|---:|---:|---:|---:|---:|---:|\n'+reviewRows.join('\n')+
 '\n\n## 未完了\n\n'+(list(review,cards.filter(c=>c.verification!=='verified'))||'なし'))
const next={},previous={}
const seasonLinks=[]
for(const row of json('seasons/registry.json').seasons){
 const dir='seasons/'+row.id+'/',f=dir+'index.md'
 const refs=json(dir+'cards.json')
 const rows=Object.entries(refs).map(([id,r])=>{const d=keys[id+'@'+r];assert(d,id);return d})
 const title=(row.id.startsWith('saien/')?'再演':'新幕')+' シーズン'+row.id.split('/')[1]
 const dest=page('seasons/'+row.id+'/cards',title+' カード',rows)
 output('seasons/'+row.id+'/cards',rows.map(d=>d.key))
 let intro='収録画像から作成した暫定一覧。過去のルール・FAQの適用時点は未確定。\n\n'
 const links=[[dest,'カード一覧（'+rows.length+'）'],['indexes/seasons/'+row.id+'/cards.json','文書キー一覧'],[dir+'cards.json','版の対応表'],[dir+'megami.json','メガミ一覧']]
 for(const [path,label] of [['composition.json','メガミ別構成・根拠'],['coverage.json','収録根拠・未確認事項'],['rules.json','適用ルール'],['rulings.json','FAQ の適用状況']])links.push([dir+path,label])
 if(row.id==='saien/1-2'){
  links.push(['indexes/megami/index.md','メガミ・眼前構築'],['indexes/rules/basic.md','基本ルール（保存版）'],['indexes/rulings/index.md','FAQ（保存版）'])
  links.push([dir+'updates/2026-11-11/rules.json','11月11日 ルール更新'],[dir+'restrictions/2026-11-06/restrictions.json','11月6日 禁止改定'])
  intro+='11月6日発表の更新7枚・追加17枚。適用開始日未確認。11月11日の記録はコア9-1-3追加・再演ウツロの項目修正。\n\n'
  links.push(['data/tournament/record.md','大会／交流祭レコードシート'],['data/announcements/2026/2026-11-06/print.md','更新カード PDF ページ別'],['data/announcements/2026/2026-11-06/announcement.md','2026年11月6日 公式告知'],
   ['data/announcements/2026/2026-11-06/cards.pdf','更新カード PDF'],
   ['indexes/rules/index.md','総合ルール（保存版）'],['indexes/rulings/saien/cards.md','カード FAQ（保存版）'])
 }
 if(fs.existsSync(dir+'changes.json')){
  const changes=json(dir+'changes.json').changes
  for(const x of changes)if(x.previous_id){
   const a=x.previous_id+'@'+x.from,b=x.id+'@'+x.to
   ;(next[a]??=[]).push(b)
   ;(previous[b]??=[]).push(a)
  }
  const log=dir+'changes.md'
  md(log,title+' 更新',changes.map(x=>'- '+(x.previous_id?link(log,keys[x.previous_id+'@'+x.from].path,x.previous_id+'@'+x.from)+' → ':'追加 ')+link(log,keys[x.id+'@'+x.to].path,x.id+'@'+x.to)).join('\n'))
  links.push([log,'更新カード・追加カード'],[dir+'changes.json','変更記録'])
 }
 for(const d of docs.filter(d=>d.path.startsWith(dir)))links.push([d.path,d.label])
 for(const u of files(dir).filter(x=>x.endsWith('update.json')))links.push([dir+u,u])
 md(f,title,intro+section(f,'資料',links))
 seasonLinks.unshift([f,title])
}
output('relations/card-successors',next)
output('relations/card-predecessors',previous)
// Document edges require an identified revision. Literal strings and NA group matches stay separate.
const outgoing={},incoming={}
function edge(from,to,type){
 assert(keys[from]&&keys[to],from+' -> '+to)
 ;((outgoing[from]??={})[type]??=[]).push(to)
 ;((incoming[to]??={})[type]??=[]).push(from)
}
for(const [type,map] of Object.entries({faq:byVersion,successor:next,reference:forward})){
 for(const [from,targets] of Object.entries(map))for(const to of new Set(targets))edge(from,to,type)
}
const versions=group(docs,'id')
const clauses=group(rules,d=>d.rule_number&&d.part+':'+d.rule_number)
for(const d of rules){
 if(d.parent&&versions[d.parent]?.length===1)edge(d.key,versions[d.parent][0],'parent')
 if(d.edition!=='saien')continue
 const refs=new Set()
 for(const m of d.text.matchAll(/(コアルール|追加ルール)(\d+(?:-\d+)+)(?![\d-])/g)){
  const targets=clauses[(m[1]==='コアルール'?'core':'append')+':'+m[2]]
  if(targets?.length===1&&targets[0]!==d.key)refs.add(targets[0])
 }
 if(d.part==='core'){
  for(const m of d.text.matchAll(/(?<![0-9A-Za-z-])(\d+(?:-\d+)+)(?=で示|に示|に従|で定|に定|で規定|における|において|の[ⅰ-ⅹiv]|から\d+-)/g)){
   if(d.text.slice(0,m.index).endsWith('追加ルール'))continue
   const hit=clauses['core:'+m[1]]
   if(hit?.length===1&&hit[0]!==d.key)refs.add(hit[0])
  }
 }
 for(const key of refs)edge(d.key,key,'reference')
}
output('relations/document-links',outgoing)
output('relations/document-backlinks',incoming)
const naCards=cards.filter(c=>c.edition==='shinmaku')
const reCards=cards.filter(c=>c.edition==='saien')
md('seasons/index.md','シーズン',section('seasons/index.md','再演',seasonLinks)+section('seasons/index.md','新幕',[['seasons/shinmaku/index.md','履歴と未確認事項']]))
top+=section(main,'再演',[
 ...seasonLinks,['seasons/index.md','シーズン一覧'],['seasons/saien/1-2/changes.md','シーズン1 → 1-2 更新履歴'],
 ['seasons/saien/1-2/restrictions/2026-11-06/restrictions.json','禁止・制限（11月6日）'],
 ['data/announcements/2026/2026-11-06/announcement.md','2026年11月6日 公式告知'],
 ['data/announcements/2026/2026-11-06/cards.pdf','更新カード PDF'],
 [page('megami/index','メガミ',megami),'メガミ・眼前構築'],
 [page('cards/index','再演 カード全版',reCards),'カード全版（'+reCards.length+'）'],
 [page('rules/basic','再演 基本ルール',docs.filter(d=>d.id.startsWith('RE-BOOK'))),'基本ルールブック（本文・原画像）']
])
const chapters={}
for(const d of docs.filter(d=>d.id.includes('-BOOK-page-'))){
 const headings=[...d.text.matchAll(/^#{2,4} (.+)$/gm)].map(m=>m[1])
 chapters[d.key]={page:d.page,printed_page:d.printed_page,edition:d.edition,path:d.path,image:d.path.replace(/md$/,'jpg'),headings}
}
output('rules/book-sections',chapters)
const bookIndex='indexes/rules/book-sections.md'
md(bookIndex,'基本ルールブック',Object.entries(chapters).map(([key,c])=>{
 const title=(c.edition==='saien'?'再演':'新幕')+' PDF '+c.page+(c.printed_page?'（誌面 '+c.printed_page+'）':'')
 return '## '+link(bookIndex,c.path,title)+' · '+link(bookIndex,c.image,'原画像')+'\n\n'+c.headings.join(' ／ ')
}).join('\n\n'))
const parts=[['intro','はじめに'],['core','コアルール'],['append','追加ルール'],['appendix','附則']]
const rulePages=parts.map(([part,name])=>[page('rules/'+part,name,rules.filter(d=>d.part===part)),name])
md('indexes/rules/index.md','総合ルール',section('indexes/rules/index.md','再演',rulePages)+section('indexes/rules/index.md','新幕',[['indexes/rules/na-clauses.md','条項別'],['indexes/rules/na.md','ページ別']]))
top+=section(main,'再演 総合ルール',rulePages)
const faqIndex='indexes/rulings/index.md'
let faqMenu=''
for(const [edition,title] of [['saien','再演'],['shinmaku','新幕']]){
 const entries=[]
 for(const [key,label] of [['general','ルール'],['keywords','キーワード'],['cards','カード']]){
  const subset=faq.filter(d=>d.edition===edition&&d.category===key)
  entries.push([page('rulings/'+edition+'/'+key,title+' FAQ '+label,subset),label+'（'+subset.filter(d=>d.document_type==='ruling').length+'問）'])
 }
 top+=section(main,title+' FAQ',entries)
 faqMenu+=section(faqIndex,title,entries)
}
md(faqIndex,'FAQ',faqMenu)
top+=section(main,'新幕',[
 ['seasons/shinmaku/index.md','版別資料・シーズン履歴'],
 [page('cards/shinmaku','新幕 カード全版',naCards),'カード全版（'+naCards.length+'）'],
 [page('rulings/shinmaku/lists','新幕 FAQ 補足',docs.filter(d=>d.document_type==='faq_list').sort((a,b)=>a.order-b.order)),'FAQ 補足'],
 ['indexes/relations/na-errata.json','附則2 エラッタ（名称一致）'],
 ['indexes/relations/na-card-to-faq-groups.json','カード名から FAQ 見出し（版の適用未確認）'],
 ['indexes/relations/na-faq-group-to-card.json','FAQ 見出しからカード名'],
 ['indexes/relations/na-faq-unresolved.json','FAQ 見出し（同名候補・未確定）'],
 ['indexes/relations/na-rule-to-printed-ids.json','条項に明記されたカード番号'],
 ['indexes/relations/na-printed-id-to-rules.json','印刷番号から条項'],
 ['indexes/relations/na-unmatched-printed-ids.json','印刷番号と一致しない表記'],
 ['indexes/rulings/shinmaku/by-owner-number.json','メガミ番号別 FAQ'],
 ['indexes/rulings/shinmaku/groups.json','FAQ 見出し・参照先'],
 [page('rules/na-clauses','新幕 総合ルール（条項別）',naRules),'総合ルール（条項別）'],
 ['indexes/relations/na-rule-references.json','条項の参照'],['indexes/relations/na-rule-referenced-by.json','条項の被参照'],
 [page('rules/na-book','新幕 基本ルール',docs.filter(d=>d.id.startsWith('NA-BOOK'))),'基本ルールブック（本文・原画像）'],
 [page('rules/na','新幕 総合ルール',docs.filter(d=>d.id.startsWith('NA-comprehensive'))),'総合ルール（ページ別）'],
 ['data/rules/comprehensive/NA/original.pdf','総合ルール PDF'],
 [page('references/na-events','新幕 大会資料',docs.filter(d=>d.id.startsWith('NA-event_'))),'大会カードリスト（見出し・原画像）とレコードシート'],
 ['data/tournament/NA/original.pdf','大会規定 PDF']
])
const assets=all.filter(x=>!x.endsWith('.md')&&!x.endsWith('.json')&&!x.endsWith('/image.png')&&!x.endsWith('.jpg'))
const af='indexes/assets.md'
md(af,'画像・PDF',assets.map(x=>'- '+link(af,'data/'+x,x)).join('\n'))
const others=docs.filter(d=>['tournament','guidelines','ruleguide','reference','announcement','restriction'].includes(d.document_type)||d.id.startsWith('NA-tournament'))
const kf='indexes/keywords/index.md'
md(kf,'《 》・【 】の出現箇所',Object.entries(topics).map(([w,ids])=>'## '+w+'\n\n'+list(kf,ids.map(id=>keys[id]))).join('\n\n'))
top+=section(main,'資料・索引',[
 [page('references','関連資料',others),'大会規則・ガイド・公式カードリスト・告知'],
 [bookIndex,'基本ルールブック（節・ページ対応）'],[page('components','構成物',docs.filter(d=>d.document_type==='component')),'構成物（版別）'],
 ['metadata/source-review.json','資料の照合記録'],[af,'構成物・新幕カード画像・更新資料'],[kf,'用語'],
 [review,'カード照合状況'],['indexes/cards/by-name.json','カード名'],['indexes/cards/by-printed-id.json','印刷番号'],
 ['indexes/cards/by-megami.json','メガミ別カード'],['indexes/relations/additional-cards.json','追加札'],
 ['indexes/relations/card-successors.json','改訂後の版'],['indexes/relations/card-predecessors.json','改訂前の版'],
 ['indexes/relations/card-to-rulings.json','カードと FAQ（見出し一致）'],
 ['indexes/relations/card-version-to-rulings.json','カードの版から FAQ'],['indexes/relations/ruling-to-card-versions.json','FAQ からカードの版'],
 ['indexes/relations/card-mentions.json','カード名の出現箇所'],['indexes/rules/by-number.json','条項番号'],
 ['metadata/documents.json','文書一覧'],['metadata/sources.json','出典'],['metadata/verification.json','確認状況'],['README.md','検索・管理方法']
])
top+=section(main,'横断索引',[
 ['indexes/cards/by-id.json','カード ID'],['indexes/cards/by-type.json','タイプ'],['indexes/cards/by-category.json','分類'],
 ['indexes/cards/by-revision.json','保存用の版番号'],['indexes/cards/by-appendix-id.json','附則での番号'],
 ['indexes/rules/index.md','総合ルール'],['indexes/rules/hierarchy.json','条項の階層'],['indexes/rules/book-sections.json','基本ルールの所在'],
 ['indexes/rulings/index.md','FAQ 一覧'],['indexes/rulings/by-category.json','FAQ 分類'],['indexes/rulings/by-anchor.json','FAQ アンカー'],
 ['indexes/rulings/by-megami.json','FAQ メガミ番号（見出し基準）'],['indexes/rulings/by-card.json','再演 カード別 FAQ'],
 ['indexes/rulings/shinmaku/by-card.json','新幕 カード別 FAQ（名称一致・適用版未確認）'],
 ['indexes/keywords/terms.json','用語の出現箇所'],['indexes/relations/rule-mentions.json','番号形式の文字列（距離等を含む）'],
 ['indexes/relations/document-links.json','文書からの参照'],['indexes/relations/document-backlinks.json','文書への参照'],
 ['indexes/relations/revisions.json','文書 ID 別の全版'],['indexes/search/documents.jsonl','検索用テキスト'],['indexes/search/rules.sqlite','全文検索 DB']
])
const report='indexes/verification.md'
const rows=Object.entries(status).map(([s,ids])=>'| '+s+' | '+ids.length+' |').join('\n')
md(report,'確認状況','[文書別の一覧](../metadata/verification.json) ・ [出典](../metadata/sources.json) ・ [照合方法](../README.md)\n\n'+
 '| 状態 | 文書数 |\n|---|---:|\n'+rows+
 '\n\n登録済み文書のみを集計。extracted は未照合。画像の目視照合は AI によるもので、人手での校正は未実施。\n\n## 判読保留・未転記・未取得\n\n'+
 (list(report,docs.filter(d=>['uncertain','pending','missing'].includes(d.verification)))||'なし')+
 '\n\n## 未取得・適用時期不明の資料と検索範囲\n\n'+
 '- 再演の旧版ルール・FAQ と適用開始日を確認できない箇所は [1](../seasons/saien/1/coverage.json)・[1-2](../seasons/saien/1-2/coverage.json) および各シーズンの対応表を参照。\n'+
 '- [新幕の過去資料](../seasons/shinmaku/index.md) の適用版と禁止・制限は未確認。ファイル名から推定しない。\n'+
 '- [FAQ の同名候補](relations/na-faq-unresolved.json) と [印刷番号の不一致](relations/na-unmatched-printed-ids.json) は確定した参照に含めない。\n'+
 '- [大会一覧表](references/na-events.md) の表内略記とカードの図記号・配置は原画像を参照。')
top+=section(main,'資料情報',[[report,'確認状況・未取得資料'],['metadata/checksums.json','原本 SHA-256'],['PROGRESS.md','作業記録']])
md(main,'桜降る代に決闘を',top)
const records=docs.map(d=>({key:d.key,edition:d.edition,path:d.path,title:d.label,body:d.text}))
write('indexes/search/documents.jsonl',records.map(x=>JSON.stringify(x)).join('\n')+'\n')
const db=new DatabaseSync('indexes/search/rules.sqlite')
db.exec("BEGIN; DROP TABLE IF EXISTS docs; CREATE VIRTUAL TABLE docs USING fts5(key,edition UNINDEXED,path UNINDEXED,title,body, tokenize='trigram')")
const stmt=db.prepare('INSERT INTO docs VALUES (?,?,?,?,?)')
for(const r of records)stmt.run(r.key,r.edition,r.path,r.title,r.body)
db.exec('COMMIT')
db.close()
console.log({documents:docs.length,faqLinks:Object.keys(rel).length,keywords:Object.keys(topics).length})
