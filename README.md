# 資料の使い方

[目次](index.md) から各版の資料を参照できる。原文は日本語。参照用の資料であり、ルールの解釈や処理は含まない。

## 検索と検証

プロジェクトのルートで Node.js 24 を使用する。追加パッケージは不要。

```powershell
node rules/tools/search.mjs "問答"
node rules/tools/search.mjs "眼前構築"
node rules/tools/build-index/build.mjs
node rules/tools/validate/check.mjs
node rules/tools/validate/offline.mjs
```

検索と索引再構築、検証は rules 内だけで実行できる。3文字以上は SQLite FTS5 の trigram、短い語は部分一致。検索結果の上限は20件。画像の文字は転記された範囲のみ検索可能。

### 資料をたどる

1. [シーズン一覧](seasons/index.md) で対象を選ぶ。再演は各シーズンの cards.json で ID に対応する版を調べる。新幕は掲載の根拠と適用時期の確認状況を先に読む。
2. [カード名](indexes/cards/by-name.json) で「斬」を引くと RE と NA の両方が見つかる。[全版](indexes/relations/revisions.json) と [文書台帳](metadata/documents.json) で ID@revision から path を得る。Markdown 本文の直接検索には ripgrep があれば `rg -F -g '*.md' '眼前構築' rules/data` を使える。
3. [参照先](indexes/relations/document-links.json) と [参照元](indexes/relations/document-backlinks.json) を同じキーで引く。parent は親条項、reference は条項番号による参照、faq は再演の見出し照合、successor は公表された改訂先。新幕の見出し照合は [別表](indexes/rulings/shinmaku/by-card.json) で ID ごとに参照する。空配列は見出しに直接の質問・注記がない場合。リンク先は [見出し台帳](indexes/rulings/shinmaku/groups.json) を参照。
4. [番号の出現箇所](indexes/relations/rule-mentions.json) には距離・手順なども含む。再演の条項間リンクは部名や参照表現があり、一意の条項を特定できるものに限定した。[確認状況](indexes/verification.md) から未照合の文書や資料の欠落を調べる。

### 再構築の確認

data は文書・画像、seasons は版の対応と根拠、metadata は出典・抽出記録、schemas は形式、tools は処理用。indexes と目次は自動生成する。metadata/na-faq.json は見出しの順序を含む正規化済みの入力なので保存する。

check.mjs はリンク・出典台帳・カード・FAQ・検索結果を検査する。offline.mjs は既存の索引と比較するため、先に build.mjs を実行する。rules 内に一時コピーを作り、Node.js のファイルアクセスをその中に限定して独立に2回構築する。SQLite は全行をキー順に比較する。終了後、一時コピーは削除する。検証は順に実行する。

原本がある環境では `node rules/tools/validate/originals.mjs` で rawdata の全パス、サイズ、SHA-256 を照合できる。索引の再生成には不要。

## 版管理

- data 以下の Markdown は先頭に YAML 形式の属性を持つ。各行の値は JSON として記録する。id と revision の組が一意のキー。r001 は保管用の識別子で、発売時の内容を保証しない。
- source は原本目録の相対パス。metadata/sources.json と checksums.json で記録を参照する。edition は出典の版、season は適用資料の集合。
- verified は原本照合済、extracted は抽出済で未検証、pending は未転記、uncertain は判読保留、missing は原本未取得。空欄や欠落からルールを推定しない。
- カードの printed_id は画像下部の番号。合奏は印刷の「RE-02/04-saine/tokoyo-A1-N-1/4」を id とし、附則の二重ハイフン表記を appendix_id に保存した。[附則表記の索引](indexes/cards/by-appendix-id.json)からも検索できる。共有カードは両方のメガミの索引に載る。
- TransForm カードは保存用の IMG- 識別子と印刷番号を併記。補助資料「嵐」「仮想樹」は番号の印刷がなく、printed_id は null。「仮想樹」は識別用の参照名。reference_name は公式リストの表記であり、カード名と異なる場合がある。
- effect_empty は固有の効果欄が空欄かを示す。《対応》《全力》の定型文は独立して転記した。追加札は additional_for で元のカードを示す。閉・開の数値は同じ版に併記する。
- 検索用に図の矢印は → または ↔、直後の数字は花弁の数、〔 〕は歯車枠のアイコン、♦ は番号末尾の改訂記号として表した。色、書体、強調、図記号の形や配置は各文書末尾の原画像を参照。
- 再演 FAQ は見出しとアンカーをシーズン1-2のカードに照合した。Form: の直後の空白と、公式リンク m05a2s3 の「朧文書：電子神渉」と「朧文書・電子神渉」の差は照合時のみ許容した。アンカーの番号はカード番号と異なることがある。過去版への適用は推定しない。
- 台帳は現存画像を基にした暫定版。シーズン1の全履歴、過去の裁定、制限の適用日には未確認部分がある。初版の問答と更新後の問答は印刷番号が異なる。カードの旧版を新しい内容で上書きしない。
- 追加資料は新しい版として別に記録し、シーズン別の参照と出典を更新してから索引を再構築する。新シーズンの取り込みは手動。

## シーズンを追加する手順

1. 新規資料の相対パス・サイズ・SHA-256 を台帳に追加し、新規・変更文書を data に保存する。既存 ID の変更は新しい revision として追加し、identity.json の版一覧も更新する。印刷番号が変わる場合は新旧の ID を変更記録に残す。
2. seasons に新しいディレクトリを作り、直前の版の対応表を基に公式発表分を反映する。変更・追加・禁止・制限は出典と日付を記録する。根拠のない適用日は null にする。旧版の参照表を変更しない。
3. registry.json の seasons に id と previous を追加し、既定版を変更する場合は default も更新する。現行の生成・検証コードには再演1-2の照合先や資料数が明記されている。新資料の根拠に合わせて対象と期待値を追加し、過去の件数検査を残す。
4. 索引を再構築し、変更前のシーズンの ID・版・文書のハッシュが維持されていることを確認する。通常検証、独立再構築の順で再検査し、未確認事項と結果を作業記録に残す。

## 初回抽出

以下は今回の rawdata スナップショットからの初回生成用。編集済の資料や別のスナップショットには上書き実行しない。通常は索引再構築だけでよい。ページ画像の生成には Windows PowerShell、PDF の文字抽出には pdftotext が必要。実行ファイルは環境変数 PDFTOTEXT で指定できる。

```powershell
node rules/tools/extract/inventory.mjs
node rules/tools/normalize/literature.mjs
node rules/tools/normalize/cards.mjs
./rules/tools/extract/pages.ps1
node rules/tools/normalize/other.mjs
node rules/tools/normalize/na-rules.mjs
node rules/tools/normalize/na-faq.mjs
node rules/tools/normalize/na-cards.mjs
./rules/tools/extract/pages.ps1 -NaEvents
node rules/tools/normalize/na-events.mjs
node rules/tools/normalize/na-history.mjs
node rules/tools/build-index/build.mjs
node rules/tools/validate/check.mjs
```

[作業記録](PROGRESS.md) を参照。

## 新幕資料

- [カード全版](indexes/cards/shinmaku.md) は同一の画像を一度だけ収録する。元ファイル名・配布先・SHA-256・重複先は [画像台帳](metadata/na-cards.json) に残す。番号のない補助資料はファイル名で識別する。印刷番号が同じ運命カードの別面には保存用の末尾記号 `-AZ` を付ける。
- `tools/normalize/na-text/` のファイル名は画像名の昇順で数えた先頭位置（0 始まり）。各項目のキーは PNG の名前。原画像を AI で照合したものに `review_method: visual` を記録した。手作業による校正は未実施。〔裂傷化〕は数値に付いた特殊な括弧、〔+1〕などは禁忌の数値。図の色・配置や枠の範囲は原画像を参照。
- `na-cards.mjs` は保存済みの画像と転記データを使用する。照合済みの文書は自動更新せず、転記と異なる場合は停止する。複数の追加元は `additional_sources` に記録する。版番号は同一 ID 内で接尾辞なしを先に、残りを接尾辞の数字順に割り当てた。[シーズン資料](seasons/shinmaku/index.md) の日付は出典の更新日で、版の適用期間は未確認。
- [FAQ 見出し](indexes/rulings/shinmaku/groups.json) は掲載順に 0 から数える。メガミ番号と名称で一意の ID に絞れたときだけ関連付ける。[同名候補](indexes/relations/na-faq-unresolved.json) は別に記録する。現存する FAQ やエラッタを過去の版には適用していない。
- [条項のカード番号](indexes/relations/na-rule-to-printed-ids.json) は「」内の NA 番号を空白と改行を除いて収録した。範囲表記は明記された両端のみ。[不一致](indexes/relations/na-unmatched-printed-ids.json) の表記は置換していない。
- [大会のカードリスト](indexes/references/na-events.md) は PDF・全ページの画像と見出しを収録。表内の略記は画像を参照。レコードシートは記入欄と説明文も転記した。原本からの画像照合には `./rules/tools/extract/pages.ps1 -NaEvents -Check` を使用する。

## シーズン・基本ルールブック・資料の照合

- coverage.json の confirmed は公表資料に掲載された版、provisional は暫定収録。effective_from が null の場合は開始日不明。rules.json と rulings.json の versions は根拠のある版のみ。空の対応表は該当文書なしを意味しない。
- composition.json の deck は眼前構築の候補11枚。additional は別置きの札など、copy_counts はその枚数、sheets は補助図版。シーズン1の assets_only は画像の分類。reference_only と component_rules は現存資料への参照で、過去の適用を示さない。
- [節別索引](indexes/rules/book-sections.md) の page は表紙から数え、printed_page は誌面のページ番号。サンプルデッキの赤字は太字。図の細部は原画像を参照。visual は AI による画像照合で、人手の校正は未実施。
- [資料の照合記録](metadata/source-review.json) は空白・タグを除く本文照合と画像・PDF の SHA-256 を記録する。構成物は画像自体を照合。ガイドの図版は HTML での出現順で、動的な表示順とは異なる。
- 原本との再照合には Windows PowerShell で `./rules/tools/extract/pages.ps1 -Check` を使う。原本と文書台帳が揃った状態で `node rules/tools/normalize/review.mjs` と `node rules/tools/normalize/seasons.mjs` が照合記録・シーズン資料を生成する。通常の索引再構築は原本不要。
