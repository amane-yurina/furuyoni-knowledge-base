import {read,copy,json,save,unpack,write} from '../lib.mjs'
import assert from 'node:assert/strict'
const dir='seasons/shinmaku/'
copy('furuyoni_commons_na/readme.txt',dir+'commons.txt')
const log=read(dir+'commons.txt').split('更新履歴').at(-1).split('===')[0]
const history=[]
function records(source,text){
 for(const m of text.matchAll(/(\d{4}\/\d\d\/\d\d) (.*?)(?=\s*\d{4}\/\d\d\/\d\d|$)/gm)){
  const season=m[2].normalize('NFKC').match(/シーズン(\d+(?:-\d+)?)/)?.[1]??null
  history.push({source,date:m[1],text:m[2],season})
 }
}
records('commons.txt',log)
records('NA-tournament-1@r001',unpack('data/tournament/NA/page-01.md').body)
records('NA-comprehensive-1@r001',unpack('data/rules/comprehensive/NA/page-01.md').body)
history.sort((a,b)=>a.date.localeCompare(b.date))
assert.equal(history.filter(x=>x.source==='NA-comprehensive-1@r001').length,20)
save(dir+'history.json',history)
const tags={}
for(const {tag,key} of Object.values(json('metadata/na-cards.json')))if(tag)(tags[tag]??=[]).push(key)
const seasons=Array.from(new Set([...Object.keys(tags),...history.map(h=>h.season).filter(Boolean)])).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
const rows=seasons.map(season=>({season,history:history.filter(h=>h.season===season),filename_only:tags[season]||[],effective_from:null,effective_until:null,cards:null,rules:null,rulings:null,restrictions:null}))
save(dir+'coverage.json',rows)
// Preserve the stated precision of the event period. No day is specified for its end.
const page2=unpack('data/tournament/NA/page-02.md').body.replace(/\s/g,'')
const origin=page2.match(/起源戦では[^。]+。([０-９]+年[０-９]+月[０-９]+日から[０-９]+年[０-９]+月)に使用できるメガミは以下の通りです。(.+)$/)
assert(origin)
const megami=origin[2].split('、')
assert.equal(megami.length,14)
const eventList=['event_cardlist_origins/page-01','event_cardlist_origins/page-02','event_cardlist_origins/page-03']
 .map(f=>unpack('data/tournament/NA/'+f+'.md'))
const headings=eventList.flatMap(d=>d.body.split('\n\n')[1].split(/\s+/))
const eligibility={format:'起源戦',source:'NA-tournament-2@r001',period:origin[1],megami,
 card_policy:'NA-tournament-3@r001',list:{sources:eventList.map(d=>d.meta.id+'@r001'),period:null,headings},
 regulation_only:megami.filter(x=>!headings.includes(x)),list_only:headings.filter(x=>!megami.includes(x))}
save(dir+'origins.json',eligibility)
const appendix=unpack('data/rules/comprehensive/NA/clauses/NA-APPENDIX-1/revisions/r001/rule.md').body
const heads=[...appendix.matchAll(/^(.+)の場合$/gm)]
save(dir+'appendix.json',heads.map((m,i)=>({source:'NA-APPENDIX-1@r001',heading:m[0],text:appendix.slice(m.index+m[0].length,heads[i+1]?.index).trim()})))
write(dir+'index.md','# 新幕 版別資料\n\n[全版](../../indexes/cards/shinmaku.md) · [版の一覧](versions.json) · [附則1](appendix.json) · [エラッタ](../../data/rules/comprehensive/NA/clauses/NA-APPENDIX-2/revisions/r001/rule.md)\n\n[更新記録](history.json) · [シーズン別の根拠](coverage.json) · [配布資料](commons.txt) · [大会規定](../../data/tournament/NA/page-01.md) · [総合ルール](../../data/rules/comprehensive/NA/page-01.md)\n\n日付は資料の更新日。ファイル名の記号と保存用の版番号から適用期間は決定しない。カードの適用版、ルール、FAQ、禁止・制限は未確認（null）。\n\n| シーズン表記 | 更新記録 | ファイル名のみ（件） |\n|---|---|---:|\n'+rows.map(r=>'| '+r.season+' | '+(r.history.map(x=>x.date).join('、')||'—')+' | '+r.filename_only.length+' |').join('\n')+'\n')
const note='\n## 起源戦\n\n[大会規定 p.2](../../data/tournament/NA/page-02.md)　'+origin[1]+'\n\n'+megami.join('、')+
 '\n\n[カード更新・禁止改訂 p.3](../../data/tournament/NA/page-03.md) · [大会用リストとの表記比較](origins.json) · [リスト PDF](../../data/tournament/NA/event_cardlist_origins/original.pdf)\n\nリストの適用時期は未確認。規定のみにある名前は'+eligibility.regulation_only.join('、')+'。リストのみにある名前は'+eligibility.list_only.join('、')+'。\n'
write(dir+'index.md',read(dir+'index.md')+note)
console.log(history.length,rows.length,heads.length)
