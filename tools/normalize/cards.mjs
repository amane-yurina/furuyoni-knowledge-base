import {raw,re,read,json,files,doc,revision,save,copy,checksums,write} from '../lib.mjs'
import assert from 'node:assert/strict'
const source=re+'rules/comprehensive-rule/appendix.html'
const appendix=read(raw+source)
const forms={}
let megami,form
for(const m of appendix.matchAll(/<h([45])>(.*?)の場合<\/h\1>([\s\S]*?)(?=<h[456]|<\/section>)/g)){
 const body=m[3].replace(/<\/?p>/g,'').trim()
 if(m[1]==='4'){
  megami=body.match(/RE-(\d+-\w+)-O/)[1]
  forms[megami]=[]
  form='origin'
 }else form='another-'+body.match(/-A(\d+)-/)[1]
 const id='RE-'+megami+'-'+form
 forms[megami].push(id)
 doc('data/megami/'+megami+'/'+form+'/megami.md',{id,title:m[2],document_type:'megami',form,megami,source,edition:'saien'},'# '+m[2]+'の場合\n\n'+body)
}
assert.equal(Object.values(forms).flat().length,35)
const updates=json('tools/normalize/revisions.json')
const cardRoot='furuyoni_commons_re/furuyoni_re/cards/'
const jsSource='offline/'+re+'js/carddata-generated.js'
const js=read(raw+jsSource)
const names={}
for(const m of js.matchAll(/^    '(\d+_\w+?)': \[([\s\S]*?)^    \]/gm)){
 for(const row of m[2].matchAll(/\{ name: '((?:\\.|[^'\\])*)'[^\n]+classKey: '([ns]_\d+)'/g))names[m[1]+'_'+row[2]]=row[1].replaceAll("\\'","'")
}
doc('data/references/official-card-data/saien.md',{id:'RE-CSV',document_type:'reference',edition:'saien',source:jsSource,title:'カードリスト（補助資料）'},'# カードリスト（補助資料）\n\n~~~js\n'+js+'\n~~~')
const first={},second={},changes=[],extra=[]
const announcement='offline/blog.sekiseiro.com/posts/2026110601.html'
const article=read(raw+announcement).split('<article>')[1].split('</article>')[0]
for(const file of files(raw+cardRoot)){
 const src=cardRoot+file
 const m=file.match(/^(\d+)_(\w+?)_(o|a\d)_(.*?)(_s1_2)?\.png$/)
 if(!m){
  extra.push(file)
  copy(src,'data/components/saien/cards/'+file)
  continue
 }
 const [,num,romaji,variant,slot,patched]=m
 const owner=num+'-'+romaji
 const stem=file.replace(/(_s1_2)?\.png$/,'').replace(/_04$/,'_4')
 const shared=stem==='02_saine_a1_n_1'
 const alternate=/^(tf_|s_a_)/.test(slot)
 const key=shared?'RE-02-04-saine-tokoyo-A1-N-1-4':alternate?'IMG-'+stem:'RE-'+owner+'-'+variant.toUpperCase()+'-'+slot.toUpperCase().replaceAll('_','-').replace('EX','Ex').replace(/-04$/,'-4')
 const id=shared?'RE-02/04-saine/tokoyo-A1-N-1/4':key
 const dir='data/cards/'+owner+'/'+key
 const rev=patched?'r002':'r001'
 const oldMondo=stem==='01_yurina_a2_n_3'
 const details=patched?updates[id]:oldMondo?{
  name:'問答',type:'攻撃',range:'2-5',damage:'3/0',
  text:'【攻撃後】相手がライフへのダメージを選んだならば、相手の山札の上から３枚を伏せ札にして、あなたは基本動作を１回行い、相手は同じ基本動作を可能ならば行う。'
 }:null
 if(patched)assert(details&&article.includes(file.replace('.png','.webp')),file)
 const {text,...info}=details||{}
 const anchor='m'+num+(variant==='o'?'':variant)+slot.replaceAll('_','').replace(/04$/,'4')
 const meta={id,edition:'saien',document_type:'card',megami:owner,form:variant,source:src,image:'image.png',revision:rev,
   verification:details?'extracted':'pending',id_basis:shared?'appendix':patched?'image':alternate?'asset':'filename',
   ...(!alternate?{faq_key:anchor}:{}),...info}
 if(shared){
  meta.shared_with='04-tokoyo'
  meta.appendix_id='RE-02/04--saine/tokoyo-A1-N-1/4'
  meta.id_basis='image'
 }
 if(!oldMondo&&names[stem])meta.reference_name=names[stem]
 if(oldMondo){delete meta.faq_key;meta.id_basis='image'}
 const dest=dir+'/revisions/'+rev+'/'
 copy(src,dest+'image.png')
 save(dest+'source.json',{source:src,sha256:checksums()[src],...(names[stem]?{reference:jsSource}:{}),...(shared?{appendix:source}:{})})
 revision(dir,meta,'# '+(meta.name||id)+'\n\n'+(text?'## カードテキスト\n\n'+text:'未転記')+'\n\n![カード画像](image.png)')
 if(patched){
  const previous_id=id==='RE-01-yurina-A2-N-2'?'RE-01-yurina-A2-N-3':id
  changes.push({type:'revision',id,previous_id,from:'r001',to:rev})
 }else if(num==='13'){
  assert(article.includes(file.replace('.png','.webp')),file)
  changes.push({type:'addition',id,to:rev})
 }else{
  assert(!first[id],id)
  first[id]=rev
 }
 second[id]=patched?'r002':second[id]||'r001'
}
assert.equal(changes.filter(x=>x.type==='revision').length,7)
for(const x of changes)if(x.from){
 assert.equal(first[x.previous_id],x.from)
 if(x.previous_id!==x.id)delete second[x.previous_id]
}
const base='seasons/saien/'
save('seasons/registry.json',{default:'saien/1-2',seasons:[{id:'saien/1',previous:null},{id:'saien/1-2',previous:'saien/1'}]})
for(const [season,cards] of [['1',first],['1-2',second]]){
 const dir=base+season+'/'
 save(dir+'season.json',{id:'saien/'+season,source:announcement,coverage:'partial',effective_from:null})
 save(dir+'cards.json',cards)
 save(dir+'megami.json',Object.fromEntries(Object.entries(forms).filter(([k])=>season==='1-2'||k!=='13-utsuro')))
}
save(base+'1-2/changes.json',{source:announcement,changes})
const rules=re+'rules/comprehensive-rule.html'
save(base+'1-2/updates/2026-11-11/update.json',{source:rules,entry:read(raw+rules).match(/2026\/11\/11[^<]+/)[0]})
const plain=article.replace(/<\/(?:h1|a|time)>/g,'\n').replace(/<(h\d|li|p|br)\b[^>]*>/g,'\n\n').replace(/<img [^>]*alt="([^"]+)"[^>]*>/g,'\n$1\n').replace(/<[^>]+>/g,'').replace(/\n{3,}/g,'\n\n').trim()
doc('data/announcements/2026/2026-11-06/announcement.md',{id:'RE-20261106',document_type:'announcement',edition:'saien',source:announcement,title:'シーズン1-2カード更新（11月禁止改定）'},'# '+plain)
const limits=plain.match(/2026年11月の禁止カード[\s\S]*?次回の禁止改定/)[0].split('次回の禁止改定')[0]
doc(base+'1-2/restrictions/2026-11-06/announcement.md',{id:'RE-20261106-BAN',document_type:'restriction',edition:'saien',source:announcement,title:'2026年11月の禁止カード'},'# '+limits)
console.log({first:Object.keys(first).length,second:Object.keys(second).length,extra:extra.length,changes:changes.length,names:Object.keys(names).length})
