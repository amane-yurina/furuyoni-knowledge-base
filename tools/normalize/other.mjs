import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {raw,re,na,read,files,doc,copy,checksums,save} from '../lib.mjs'
import assert from 'node:assert/strict'
const pdfTool=process.env.PDFTOTEXT||'C:/Program Files/Git/mingw64/bin/pdftotext.exe'
const sources=checksums()
for(const [edition,code,source,total] of [['saien','RE','saien_rulebook.pdf',32],['shinmaku','NA','furuyoni_rulebook.pdf',28]]){
 const dir='data/rules/basic/'+edition+'-rulebook/revisions/r001/'
 for(let i=1;i<=total;i++){
  const name='page-'+String(i).padStart(2,'0')
  const image=name+'.jpg'
  assert(fs.statSync(dir+image).size>10000)
  const title='基本ルールブック p.'+i
  doc(dir+name+'.md',{id:code+'-BOOK-'+name,verification:'pending',document_type:'page',edition,title,source,page:i,image},
      '# '+title+'\n\n![原本]('+image+')')
 }
 const root=edition==='saien'?'furuyoni_commons_re/furuyoni_re/':'furuyoni_commons_na/furuyoni_na/'
 for(const f of files(raw+root+'board_token'))copy(root+'board_token/'+f,'data/components/'+edition+'/board_token/'+f)
}
for(const [source,kind,pages] of [['furuyoni_comprehensive_rule.pdf','comprehensive',86],[na+'dl/event_regulation.pdf','tournament',10]]){
 const parts=execFileSync(pdfTool,['-enc','UTF-8',raw+source,'-'],{encoding:'utf8'}).replaceAll('\r','').split('\f')
 if(parts.at(-1).trim()==='')parts.pop()
 assert.equal(parts.length,pages)
 const dir=kind==='comprehensive'?'data/rules/comprehensive/NA/':'data/tournament/NA/'
 parts.forEach((s,i)=>{
  const title=(kind==='comprehensive'?'新幕 総合ルール':'新幕 大会レギュレーション')+' p.'+(i+1)
  doc(dir+'page-'+String(i+1).padStart(2,'0')+'.md',{id:'NA-'+kind+'-'+(i+1),document_type:'page',source,page:i+1,edition:'shinmaku',title,verification:s.trim()?'extracted':'pending'},'# '+title+'\n\n'+s)
 })
}
for(const [source,dest] of [
 ['furuyoni_comprehensive_rule.pdf','data/rules/comprehensive/NA/original.pdf'],
 [na+'dl/event_regulation.pdf','data/tournament/NA/original.pdf'],
 ['offline/blog.sekiseiro.com/files/cards_s1_to_s2_utsuro.pdf','data/announcements/2026/2026-11-06/cards.pdf'],
 [re+'events/event-apply/dl/record_2026_s1_2.pdf','data/tournament/record_2026_s1_2.pdf']
])copy(source,dest)
for(const source of Object.keys(sources)){
 if(source.startsWith('furuyoni_commons_na/furuyoni_na/cards/')){
  copy(source,'data/references/shinmaku-cards/'+source.split('/').pop())
 }
 if(source.includes('/img/rules/renewal/'))copy(source,'data/references/renewal/'+source.split('/').pop())
 const tournament=source.startsWith(re+'events/')
 const guide=source.includes('/rules/ruleguide/')
 const extra=source.startsWith('offline/'+re+'add-contents/')
 if(!source.endsWith('.html')||!(tournament||guide||extra))continue
 const name=extra?source.split('/').at(-2):source.split('/').pop().replace('.html','')
 const html=read(raw+source)
 const body=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1]||html.split(/<body[^>]*>/)[1].split('</body>')[0]
 const title=html.match(/<title>(.*?)<\/title>/)?.[1]?.split('|')[0].trim()||name
 const s=body.replace(/<!--[\s\S]*?-->|<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/g,'')
 .replace(/<h([1-6])[^>]*>/g,(_,i)=>'\n'+'#'.repeat(+i)+' ').replace(/<br\s*\/?>|<\/(?:p|li|div|tr)>/g,'\n')
 .replace(/<\/t[dh]>/g,'　').replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&copy;/g,'©')
 .replace(/\n[ \t]*/g,'\n').replace(/\n{3,}/g,'\n\n').trim()
 const type=tournament?'tournament':guide?'ruleguide':'guidelines'
 doc('data/'+(tournament?'tournament':'references/'+type)+'/'+name+'.md',{id:'RE-'+name,document_type:type,source,edition:'saien',title},'# '+title+'\n\n'+s)
}
