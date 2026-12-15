import {read,unpack,revision,doc,save,digest} from '../lib.mjs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const pdf='data/rules/comprehensive/NA/'
const pages=execFileSync(process.env.PDFTOTEXT||'C:/Program Files/Git/mingw64/bin/pdftotext.exe',['-enc','UTF-8','-layout',pdf+'original.pdf','-'],{encoding:'utf8'}).replaceAll('\r','').trimEnd().split('\f')

assert.equal(pages.length,86)
const flat=s=>s.replace(/\s/g,'')
const rows=[],hashes=[],ids=new Set()
const source='furuyoni_comprehensive_rule.pdf',edition='shinmaku'
let full=''
for(const [i,layout] of pages.entries()){
 const page=i+1,file=pdf+'page-'+String(page).padStart(2,'0')+'.md'
 const {meta,body}=unpack(file)
 const old=flat(body.split('\n').slice(1).join('')),s=flat(layout)
 if(i===0||page===53)assert.deepEqual([...old.replaceAll('-','')].sort(),[...s.replaceAll('-','')].sort())
 else assert.equal(old.replaceAll('-',''),s.replaceAll('-',''))
 doc(file,{...meta,extraction:'pdftotext -layout'},'# '+meta.title+'\n\n'+layout)
 assert.equal(flat(unpack(file).body.split('\n').slice(1).join('')),s)
 hashes.push(digest(s))
 const part=i===0?'na-intro':i<38?'na-core':i<74?'na-append':'na-appendix'
 const footer=i===0?1:i<38?i:i<74?null:i<84?i-73:i-83
 let text=layout.trim()
 if(footer){
  assert.equal(text.split('\n').at(-1).trim(),String(footer))
  text=text.slice(0,text.lastIndexOf('\n'))
 }
 full+=flat(text)
 for(const line of text.split('\n')){
  // On p.66 a reference wraps to the start of the next line.
  const m=i>0&&i<74&&line!=='21-6-1 によって参照される。'&&line.match(/^(?:§(\d+)|(\d+(?:-\d+)+))(?=\s|$)/)
  if(m||rows.at(-1)?.part!==part||line.startsWith('附則 2 エラッタ')){
   const num=m?m[1]||m[2]:i>=74?String(footer===1&&i===84?2:1):null
   const base=part.toUpperCase()+'-',id=base+(num||'TITLE')
   const parent=num?.includes('-')?base+num.slice(0,num.lastIndexOf('-')):null
   if(parent)assert(ids.has(parent),parent)
   assert(!ids.has(id),id);ids.add(id)
   rows.push({id,source,edition,document_type:'rule',part,parent,rule_number:num,order:rows.length,title:line.trim(),page,lines:[]})
  }else rows.at(-1).lines.push(line)
  if(line.trim())rows.at(-1).end_page=page
 }
}
assert.equal(rows.map(r=>flat(r.title+r.lines.join(''))).join(''),full)
assert.equal(rows.filter(r=>r.rule_number&&r.part!=='na-appendix').length,426)
const hashesById={}
for(const {lines,...r} of rows){
 const text=lines.join('\n').trim().replace(/(NA-[\w/-]*-)\n\s*/g,'$1')
 const refs=new Set()
 for(const m of text.matchAll(/(?<![\w-])\d+(?:-\d+)+(?![\w)-])/g)){
  const number=m[0],prior=text.slice(0,m.index)
  if(/適正距離\s*$/.test(prior))continue
  if(number==='5-1'&&prior.endsWith('5-3) '))continue
  const core=/コアルールの?\s*$/.test(prior)||r.part==='na-append'&&/^9-2-[23]$/.test(number)&&prior.includes('コアルールの 9-2-1')
  const target=(core?'NA-CORE':r.part.toUpperCase())+'-'+number
  if(ids.has(target))refs.add(target)
  else assert.fail(r.id+' '+number)
 }
 for(const m of text.matchAll(/附則\s*([12])/g))refs.add('NA-APPENDIX-'+m[1])
 const body=('# '+r.title+'\n\n'+text).trim()+'\n'
 revision(pdf+'clauses/'+r.id,{...r,references:[...refs]},body)
 hashesById[r.id]=digest(body)
}
save('metadata/na-rules.json',{pages:hashes,clauses:hashesById})
console.log(rows.length)
