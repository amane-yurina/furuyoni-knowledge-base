import assert from 'node:assert/strict'
import {na,copy,doc,hashFile,checksums,save,unpack} from '../lib.mjs'

// The event sheets contain abbreviated text. Keep the full scans separate from card revisions.
const list=[
 'ユリナ　ユリナ 第一章　ユリナ 調停者　サイネ\nサイネ 第二章　サイネ 徒神　ヒミカ　ヒミカ 原初',
 'トコヨ　トコヨ 旅芸人　トコヨ 徒神　オボロ\nオボロ 第三章　オボロ 消失　ユキヒ',
 'ユキヒ 社交界　シンラ　シンラ 教主\nハガネ　ハガネ 鍛冶師　チカゲ　チカゲ 第四章',
 'クルル　クルル 探索者　クルル 徒神　サリヤ\nサリヤ 帰還　ライラ　ライラ 祈祷師　ウツロ',
 'ホノカ　ホノカ 桜花拝\nウツロ 終章　コルヌ　ヤツハ　ヤツハ 完全態',
 'ヤツハ 自我　ハツミ　ハツミ 徒神　ミズキ\nメグミ　カナヱ　カムヰ',
 'レンリ　レンリ 歴史家　アキナ　シスイ\nミソラ　イヌル　マヒル　アクル'
]
const origins=[
 'ユリナ　サイネ　トコヨ　オボロ\nユキヒ　ウツロ　ヤツハ',
 'ホノカ　ハツミ　メグミ\nカナヱ　カムヰ　レンリ',
 'ミソラ'
]
const record=[
 '番号　エントリーネーム',
 ...[...'一二三四五'].map(n=>n+'回戦').concat('拡張枠','拡張枠').map(s=>s+'　番号　対戦相手エントリーネーム　累計点数　+3 勝 / +1 分 / +0 敗'),
 'ルールに応じて自分の宿すメガミにチェックを入れてください。',
 '勝敗は該当するところに〇印を付け、勝利なら３点、引き分けなら１点、敗北なら０点を得ます。\nそして累計点数を記入してください。',
 'イベントにおいて何かしらのチェックが必要な場合、こちらをご利用ください。\n例：大会ドロップ、賞品配布',
 'チェック欄１　チェック欄２',
 '使用メガミ',
 ...'ユリナ サイネ ヒミカ トコヨ オボロ ユキヒ シンラ ハガネ チカゲ クルル サリヤ ライラ ウツロ'.split(' ').map((name,i)=>
  name+'　O　A1　A2　　'+'ホノカ コルヌ ヤツハ ハツミ ミズキ メグミ カナヱ カムヰ レンリ アキナ シスイ ミソラ イニル'.split(' ')[i]+(i===12?'　O1　O2　O3':'　O　A1　A2'))
].join('\n\n')
const manifest={}
for(const [name,pages] of Object.entries({event_cardlist:list,event_cardlist_origins:origins,event_record:[record]})){
 const source=na+'dl/'+name+'.pdf',dir='data/tournament/NA/'+name+'/',pdf=dir+'original.pdf'
 copy(source,pdf)
 assert.equal(hashFile(pdf),checksums()[source])
 for(const [i,text] of pages.entries()){
  const page=i+1,id='NA-'+name+'-'+page,file='page-0'+page,image=file+'.jpg'
  const isRecord=name==='event_record'
  const title=isRecord?'桜降る代に決闘を 大会 / 交流祭レコードシート':name+'.pdf p.'+page+' 見出し'
  const fields={id,source,document_type:'page',edition:'shinmaku',title,page,image,
   transcription:isRecord?'form':'headings',verification:isRecord?'verified':'extracted',review_method:'visual'}
  const body='# '+title+'\n\n'+text+'\n\n[PDF](original.pdf#page='+page+')\n\n![原画像]('+image+')'
  const path=dir+file+'.md'
  doc(path,fields,body)
  assert.equal(unpack(path).body.trim(),body)
  manifest[id+'@r001']={pdf,image:dir+image,sha256:hashFile(dir+image),hash:hashFile(path)}
 }
}
save('metadata/na-events.json',manifest)
