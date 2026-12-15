// One-time comparison against the captured originals. Normal builds do not need rawdata.
import assert from 'node:assert/strict'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {raw,read,write,json,save,files,unpack,hashFile,checksums,copy,link,doc} from '../lib.mjs'

const sums=checksums(), docs=Object.values(json('metadata/documents.json'))
const assets={}, reviewed={}, cache=new Map()
function source(src){
 if(!cache.has(src)){
  assert.equal(hashFile(raw+src),sums[src],src)
  cache.set(src,read(raw+src))
 }
 return cache.get(src)
}
function asset(src,dest){
 copy(src,dest)
 assert.equal(hashFile(dest),sums[src],dest)
 assets[dest]=src
}
const flat=s=>s.replace(/<!--[\s\S]*?-->|<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/g,'')
 .replace(/<[^>]*>/g,'').replaceAll('&amp;','&').replaceAll('&copy;','©').replaceAll('&nbsp;',' ')
 .replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&#39;',"'").replace(/\s/g,'')
function compare(d,expected,method,figures=[]){
 const {meta,body}=unpack(d.path)
 const original=body.split('\n\n## 図版・画像（掲載順）')[0].trim()
 const actual=original.split('\n').slice(1).join('\n').replace(/^#{1,6} /gm,'')
 assert.equal(flat(actual),flat(expected),d.id)
 const appendix=figures.length?'\n\n## 図版・画像（掲載順）\n\n'+figures.map((f,i)=>(i+1)+'. '+link(d.path,f.path,f.label)).join('\n'):''
 const revised=original+appendix+'\n'
 if(meta.verification==='verified')assert.equal(body,revised,d.id)
 else{
  assert.equal(meta.verification,'extracted')
  write(d.path,read(d.path).replace('verification: "extracted"','verification: "verified"').slice(0,-body.length)+revised)
 }
 reviewed[d.path]={method,sha256:hashFile(d.path),...(figures.length?{figures}:{})}
}
for(const d of docs.filter(d=>['tournament','ruleguide','guidelines','announcement','restriction'].includes(d.document_type))){
 if(d.source.endsWith('.pdf'))continue
 const html=source(d.source)
 let part=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1]??html.split(/<body[^>]*>/)[1].split('</body>')[0]
 if(['announcement','restriction'].includes(d.document_type))part=html.split('<article>')[1].split('</article>')[0]
 if(d.document_type==='restriction')part=part.split('2026年11月の禁止カード').at(-1).split('次回の禁止改定')[0].replace(/^.*?<\/h\d>/,'')
 const figures=[]
 const content=part.replace(/<!--[\s\S]*?-->/g,'').replace(/<img\b[^>]*?\bsrc="([^"]+)"[^>]*>/g,(tag,href,offset)=>{
  const url=new URL(href,'https://'+d.source.replace(/^offline\//,''))
  let src='offline/'+url.host+url.pathname
  if(!sums[src]&&d.id==='RE-amane2')src=src.replace('/special/images/','/special/amane2/images/')
  assert(sums[src],src)
  const dest='data/references/figures/'+url.host+'/'+src.split('/').slice(-2).join('/')
  asset(src,dest)
  const alt=tag.match(/\balt="([^"]*)"/)?.[1]
  const container=part.slice(0,offset).match(/<div\s+([^>]+)>\s*$/)?.[1]??''
  figures.push({path:dest,href,container,label:alt||path.basename(dest)})
  return d.document_type==='announcement'?alt??'':''
 })
 compare(d,d.document_type==='announcement'?content.replace(d.title,''):content,'html-text',figures)
}

for(const d of docs.filter(d=>d.document_type==='note')){
 const html=source(d.source)
 const headings=[...html.matchAll(/<(?:h4|p) class="(?:faq-category-title|komidashi)" id="([^"]+)"[^>]*>.*?<\/(?:h4|p)>/gs)]
 const h=headings[d.order]
 assert.equal(h[1],d.anchor)
 const block=html.slice(h.index+h[0].length,headings[d.order+1]?.index)
 const expected=d.edition==='saien'?
  [...block.matchAll(/<p class="faq-note">[\s\S]*?<\/p>|<(ul|ol) class="faq-notes">.*<\/\1>/g)].map(m=>m[0]):
  [...block.split('<p class="paragraph question">')[0].matchAll(/<p class="paragraph answer">[\s\S]*?<\/p>/g)].map(m=>m[0])
 assert(expected.length,d.id)
 compare(d,expected.join(''),'faq-block')
}
asset('furuyoni.sekiseiro.com/re/events/event-apply/dl/record_2026_s1_2.pdf','data/tournament/record_2026_s1_2.pdf')
asset('offline/blog.sekiseiro.com/files/cards_s1_to_s2_utsuro.pdf','data/announcements/2026/2026-11-06/cards.pdf')
const pdf='data/tournament/NA/original.pdf'
const pages=execFileSync(process.env.PDFTOTEXT||'C:/Program Files/Git/mingw64/bin/pdftotext.exe',
 ['-layout','-enc','UTF-8',pdf,'-'],{encoding:'utf8'}).split('\f')
assert.equal(pages.length,11)
for(const d of docs.filter(d=>d.id.startsWith('NA-tournament-'))){
 assert.equal(hashFile(pdf),sums[d.source])
 assets[pdf]=d.source
 compare(d,pages[d.page-1],'pdf-layout-text')
}
for(const rel of files('data/components').filter(x=>x.endsWith('.png'))){
 const [edition,folder,file]=rel.split('/')
 const src=edition==='saien'?'furuyoni_commons_re/furuyoni_re/':'furuyoni_commons_na/furuyoni_na/'
 const dest='data/components/'+rel
 asset(src+folder+'/'+file,dest)
 const id=(edition==='saien'?'RE':'NA')+'-ASSET-'+folder+'-'+file.slice(0,-4)
 const f=dest.slice(0,-4)+'.md'
 doc(f,{id,document_type:'component',edition,source:assets[dest],title:file,image:file,verification:'verified'},'# '+file+'\n\n!['+file+']('+file+')')
}
for(const name of ['token.png','token_d.png']){
 asset('offline/furuyoni.sekiseiro.com/re/rules/ruleguide/ruleimg/'+name,'data/references/figures/furuyoni.sekiseiro.com/ruleimg/'+name)
}
save('metadata/source-review.json',{reviewed,assets})
console.log({reviewed:Object.keys(reviewed).length,assets:Object.keys(assets).length})
