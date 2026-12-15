import fs from 'node:fs'
import assert from 'node:assert/strict'
import {raw,read,re,na,json,save,revision,doc,digest,localRuleLinks} from '../lib.mjs'
const text=s=>s.replace(/<!--[\s\S]*?-->/g,'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'')
 .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g,x=>({'&nbsp;':' ','&amp;':'&','&gt;':'>','&lt;':'<','&quot;':'"','&#39;':"'"})[x])
 .replace(/[ \t]*\n[ \t]*/g,'\n').replace(/\n{3,}/g,'\n\n').trim()
const flat=s=>text(s).replace(/\s/g,'')
const counts={},base='data/rules/comprehensive/'
for(const part of ['intro','core','append','appendix']){
 const source=re+'rules/comprehensive-rule/'+part+'.html'
 const main=read(raw+source).split('<section class="cr-section')[1].split('</main>')[0]
 const content=main.slice(main.indexOf('<h2')).replace(/<\/?(?:section|div)\b[^>]*>/g,'')
 const hs=[...content.matchAll(/<h([2-6])([^>]*)>(.*?)<\/h\1>/gs)]
 const stack=[],seen=new Set()
 let rebuilt=''
 for(const [order,m] of hs.entries()){
  const level=Number(m[1]),title=text(m[3])
  const anchor=m[2].match(/id="([^"]+)"/)?.[1]||(order===0?part:null)
  const number=anchor?.split('-sec-')[1]
  const id='RE-'+(anchor||part+'-'+digest(stack[level-1]+' '+title).slice(0,12)).replace('-sec-','-').toUpperCase()
  assert(!seen.has(id),id);seen.add(id)
  const fields={id,edition:'saien',document_type:'rule',title,source,anchor,order,part,parent:stack[level-1]??null,rule_number:number??null}
  stack.length=level;stack[level]=id
  const body=content.slice(m.index+m[0].length,hs[order+1]?.index).trim()
  // Keep nested lists, tables and examples as HTML blocks inside Markdown.
  rebuilt+=title+body
  const group=({intro:'introduction',append:'additional'})[part]||part
  const dir=base+group+'/'+(number?number.split('-')[0].padStart(2,'0')+'/':'')+id
  revision(dir,fields,'# '+title+'\n\n'+localRuleLinks(dir+'/revisions/r001',body))
 }
 assert.equal(flat(rebuilt),flat(content))
 counts[part]=hs.length
}
const registry='metadata/faq-ids.json'
const known=fs.existsSync(registry)?json(registry):{}
for(const [prefix,source,edition] of [['RE',re+'rules/faq.html','saien'],['NA',na+'faq.html','shinmaku']]){
 const s=read(raw+source)
 const categories=[...s.matchAll(/<(h4|p) class="(?:faq-category-title|komidashi)" id="([^"]+)"[^>]*>(.*?)<\/\1>/gs)]
 const seen=new Set(),occurrences={},noted=new Set()
 let qs=0,as=0,labels=0,notes=0
 for(const [i,m] of categories.entries()){
  const anchor=m[2],group=prefix+'-FAQ-'+anchor.toUpperCase()
  const block=s.slice(m.index+m[0].length,categories[i+1]?.index)
  const entries=[...block.matchAll(/<p class="(faq-q|faq-a|paragraph question|paragraph answer)">([\s\S]*?)<\/p>/g)]
  let subject=text(m[3])
  const type=anchor.startsWith('m')?'cards':anchor.startsWith('k')?'keywords':'general'
  const dir='data/rules/rulings/'+type+'/'+group+'/'
  const meta={edition,source,anchor,category:type,order:i}
  const other=[...block.matchAll(/<p class="faq-note">([\s\S]*?)<\/p>|^[ \t]*<(ul|ol) class="faq-notes">.*<\/\2>[ \t]*$/gm)]
    .map(x=>x[1]?text(x[1]):x[0].trim().replace(/<a [^>]*>|<\/a>/g,''))
  if(prefix==='RE'&&anchor==='m13n4'&&!subject&&text(entries[0][2])==='Q：「重圧」'){
    subject='「重圧」';entries.shift();labels++
  }
  while(entries[0]?.[1]==='paragraph answer'){
   other.push(text(entries.shift()[2]));as++
  }
  if(other.length){
   const suffix=noted.has(group)?'-'+digest(subject).slice(0,12):''
   noted.add(group)
   doc(dir+'notes'+suffix+'.md',{...meta,id:group+'-NOTES'+suffix,document_type:'note',title:subject},'# '+subject+'\n\n'+other.join('\n\n'))
   notes++
  }
  const isQ=e=>['faq-q','paragraph question'].includes(e[1])
  for(let j=0;j<entries.length;){
   const q=entries[j++],answers=[]
   assert(isQ(q),group)
   while(j<entries.length&&!isQ(entries[j]))answers.push(text(entries[j++][2]))
   assert(answers.length,group)
   const question=text(q[2])
   const key=group+':'+digest(question)
   const seq=occurrences[key]=(occurrences[key]||0)+1
   const mapping=known[group]??={}
   const id=mapping[key+'#'+seq]??=group+'-'+String(Object.keys(mapping).length+1).padStart(3,'0')
   assert(!seen.has(id));seen.add(id)
   revision(dir+id,{...meta,id,document_type:'ruling',subject,position:qs,answers:answers.length},
     '# '+subject+'\n\n## Q\n\n'+question+'\n\n## A\n\n'+answers.join('\n\n'))
   qs++;as+=answers.length
  }
 }
 assert.equal(qs+labels,s.match(/<p class="(?:faq-q|paragraph question)">/g).length)
 assert.equal(as,s.match(/<p class="(?:faq-a|paragraph answer)">/g).length)
 counts[prefix]={qs,as,labels,notes}
}
save(registry,known)
save('metadata/literature-counts.json',counts)
console.log(counts)
