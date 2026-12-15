import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {read,files,unpack,write,json,save,checksums,hashFile,digest,revision,link} from '../lib.mjs'
const dir='data/references/shinmaku-cards/',all=files(dir),names=all.filter(x=>x.startsWith('na_'))
const sums=checksums(),src='furuyoni_commons_na/furuyoni_na/cards/',mirror='furuyoni_commons_re/old_series/furuyoni_na/cards/'
const catalog={},groups={},hashes={},byFile={},edition='shinmaku'
for(const file of all){
 const sha=hashFile(dir+file)
 assert.equal(sha,sums[src+file]);assert.equal(sha,sums[mirror+file])
 catalog[file]={source:src+file,mirror:mirror+file,sha,kind:file.startsWith('cardback')?'back':'marker'}
}
for(const [i,file] of names.entries()){
 const row=catalog[file],stem=file.slice(0,-4),alias=hashes[row.sha]
 row.position=i;row.kind='card'
 if(alias){row.duplicate_of=alias;continue}
 hashes[row.sha]=file
 const suffix=stem.match(/_(s\d+(?:_\d)?|rework)$/)?.[1]??null
 const [,no,owner,...parts]=(suffix?stem.slice(0,-1-suffix.length):stem).split('_')
 const special=/_chara_|_message_|_st(?:_|$)|_di\d|_aa1_t_/.test(stem)
 const tf=stem.includes('_tf_'),fate=stem.includes('_f_')
 const base='NA-'+no+'-'+owner+'-'+parts.join('-').toUpperCase().replace('-EX','-Ex')
 let printed_id=special?null:base
 if(no==='20')printed_id=base.replace(/-P-(\d)/,'-P-0$1').replace(/-W$/,'-WILL')
 if(fate)printed_id=base.replace('innealra-','').replace(/-AZ$/,'')
 if(tf)printed_id='TransForm Card '+(parts[0]==='o'?'0':'A1-0')+parts.at(-1)
 if(i===56)printed_id='NA-02/04-saine/tokoyo-A1-N-1/4'
 const id=tf||special?base:printed_id+(stem.endsWith('_az')?'-AZ':'')
 const tag=suffix?.startsWith('s')?suffix.slice(1).replace('_','-'):null
 Object.assign(row,{printed_id,id,megami:'NA-'+no+'-'+owner,form:parts[0].toUpperCase(),suffix,tag})
 ;(groups[id]??=[]).push(file)
}
const textDir='tools/normalize/na-text/'
for(const f of files(textDir)){
 const data=json(textDir+f)
 for(const [name,t] of Object.entries(data)){
  assert(catalog[name]?.id&&!byFile[name],name)
  byFile[name]=t
 }
}
const versions={},root='data/cards/NA/',manifest='metadata/na-cards.json'
const prior=fs.existsSync(manifest)?json(manifest):{}
for(const [id,items] of Object.entries(groups)){
 // Local r-numbers distinguish files. The official effective interval is unknown.
 items.sort((a,b)=>(catalog[a].suffix||'').localeCompare(catalog[b].suffix||'','en',{numeric:true}))
 const folder=root+id.replaceAll('/','_')
 for(const [n,file] of items.entries()){
  const row=catalog[file],{source,printed_id,megami,form,suffix}=row
  const rev='r'+String(n+1).padStart(3,'0'),key=id+'@'+rev
  const dest=folder+'/revisions/'+rev+'/card.md'
  const t=byFile[file],image=path.posix.relative(path.posix.dirname(dest),dir+file)
  const meta={id,edition,document_type:'card',revision:rev,source,image,printed_id,megami,form,suffix,id_basis:printed_id?'image':'filename',verification:'pending'}
  if(id.includes('saine/tokoyo'))meta.shared_with='NA-04-tokoyo'
  let body='# '+(t?.name||id)+'\n\n'+(printed_id?'印刷番号　'+printed_id+'\n\n':'')
  if(t){
   const {effect,...fields}=t
   assert(t.name&&t.category&&t.type&&typeof effect==='string',file)
   Object.assign(meta,fields,{effect_empty:!effect.replace(/^(このカードは相手の攻撃に対して割り込んで使用できる。|このカードを使うならば、メインフェイズに他に何もできない。)/,'').trim(),verification:t.verification||'extracted'})
   for(const [k,label] of Object.entries({category:'分類',type:'種別',range:'適正距離',damage:'ダメージ',capacity:'納',cost:'消費'})){
    if(t[k]!=null)body+=label+'　'+t[k]+'\n\n'
   }
   body+='## カードテキスト\n\n'+(effect?effect+'\n\n':'')
  }
  body+='![原画像]('+image+')'
  if(fs.existsSync(dest)){
   const old=unpack(dest)
   assert.equal(old.meta.source,source)
   if(!['verified','uncertain'].includes(old.meta.verification))assert.equal(hashFile(dest),prior[file]?.hash,dest)
   if(old.meta.verification==='pending'&&(t||old.meta.printed_id!==printed_id)){
    assert.equal(hashFile(dest),prior[file]?.hash,dest)
    write(dest,read(dest).replace('verification: "pending"','verification: "extracted"'))
   }
  }
  revision(folder,meta,body)
  assert.equal(unpack(dest).body.trim(),body,dest)
  assert.deepEqual(unpack(dest).meta,meta,dest)
  Object.assign(row,{key,path:dest,hash:hashFile(dest)})
  ;(versions[id]??=[]).push({key,file,suffix,effective_from:null,effective_until:null})
 }
}
for(const row of Object.values(catalog))if(row.duplicate_of)row.key=catalog[row.duplicate_of].key
assert.equal(all.length,660);assert.equal(Object.keys(hashes).length,646)
save(manifest,catalog)
save('seasons/shinmaku/versions.json',versions)
console.log({ids:Object.keys(groups).length,images:names.length,versions:Object.keys(hashes).length,transcribed:Object.keys(byFile).length})
