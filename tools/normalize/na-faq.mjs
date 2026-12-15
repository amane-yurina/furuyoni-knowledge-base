import {raw,na,read,files,save,unpack,digest,checksums,hashFile,doc} from '../lib.mjs'
import assert from 'node:assert/strict'
const source=na+'faq.html',s=read(raw+source)
assert.equal(hashFile(raw+source),checksums()[source])
const clean=x=>x.replace(/<!--[\s\S]*?-->/g,'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'')
 .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g,x=>({'&nbsp;':' ','&amp;':'&','&gt;':'>','&lt;':'<','&quot;':'"','&#39;':"'"})[x])
 .replace(/[ \t]*\n[ \t]*/g,'\n').replace(/\n{3,}/g,'\n\n').trim()
const dir='data/rules/rulings/'
const docs=files(dir).filter(f=>f.endsWith('.md')&&!f.endsWith('index.md')&&!f.startsWith('lists/')).flatMap(f=>{
 const path=dir+f,{meta}=unpack(path)
 return meta.source===source?[[meta.id+'@'+meta.revision,{...meta,path}]]:[]
})
const headings=[...s.matchAll(/<p class="komidashi" id="([^"]+)"[^>]*>(.*?)<\/p>/gs)]
let qs=0,as=0,notes=0,multi=0
const groups=[],entries={}
for(const [order,m] of headings.entries()){
 const anchor=m[1],subject=clean(m[2]),block=s.slice(m.index+m[0].length,headings[order+1]?.index)
 const rows=docs.filter(([,d])=>d.order===order).sort((a,b)=>(a[1].position??-1)-(b[1].position??-1))
 const parts=[...block.matchAll(/<p class="paragraph (question|answer)">([\s\S]*?)<\/p>/g)]
 const links=[...block.matchAll(/<a href="#([^"]+)">([^<]*)<\/a>/g)].filter(x=>x[1]!=='mokuji').map(x=>({anchor:x[1],label:x[2]}))
 const lists=[...block.matchAll(/<(ul|ol) class="paragraph">([\s\S]*?)<\/\1>/g)].map(x=>x[0].replace(/<a [^>]*>|<\/a>/g,'').replace(/^ +/gm,''))
 const id='NA-FAQ-LIST-'+String(order).padStart(3,'0')
 if(lists.length){
  const body='# '+subject+'\n\n'+lists.join('\n\n')
  doc('data/rules/rulings/lists/'+id+'.md',{source,id,document_type:'faq_list',edition:'shinmaku',title:subject,anchor,order},body)
  entries[id+'@r001']={order,kind:'list',sha256:digest(body+'\n')}
 }
 assert(rows.length||lists.length,anchor)
 groups.push({list:lists.length?id+'@r001':null,order,anchor,subject,card_anchor:m[2].match(/card\.html#([^"]+)/)?.[1]??null,links,keys:rows.map(([k])=>k)})
 let i=0
 for(const [key,d] of rows){
  assert.equal(d.anchor,anchor)
  const question=parts[i][1]==='question'?clean(parts[i++][2]):null
  const answers=[]
  while(parts[i]?.[1]==='answer')answers.push(clean(parts[i++][2]))
  assert(answers.length)
  const {body}=unpack(d.path)
  assert.equal(body.trim(),'# '+subject+'\n\n'+(question?'## Q\n\n'+question+'\n\n## A\n\n':'')+answers.join('\n\n'))
  if(question){
   assert.equal(d.position,qs++);assert.equal(d.answers,answers.length)
   if(answers.length>1)multi++
  }else{
   assert.equal(d.document_type,'note');assert.equal(answers.length,1);notes++
   assert.match(answers[0],/FAQはありません。|FAQもご覧ください。/)
  }
  entries[key]={order,kind:question?'qa':answers[0].includes('ありません')?'no_faq':'see_also',answer_start:as,answers:answers.length,sha256:digest(body)}
  as+=answers.length
 }
 assert.equal(i,parts.length)
}
assert.deepEqual([qs,as,notes,multi],[835,905,68,2])
assert.equal(docs.length,Object.values(entries).filter(x=>x.kind!=='list').length)
save('metadata/na-faq.json',{groups,entries})
console.log({qs,as,notes,multi,groups:groups.length,links:groups.flatMap(g=>g.links).length})
