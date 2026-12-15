import './lib.mjs'
import {DatabaseSync} from 'node:sqlite'
export function search(term,limit=20){
 if(!term?.trim())throw new Error('検索語を指定してください')
 const db=new DatabaseSync('indexes/search/rules.sqlite',{readOnly:true})
 try{
  return [...term].length<3?
    db.prepare('SELECT key,title,path FROM docs WHERE instr(title,?) OR instr(body,?) OR instr(key,?) ORDER BY instr(title,?)=0,key LIMIT ?').all(term,term,term,term,limit):
    db.prepare('SELECT key,title,path FROM docs WHERE docs MATCH ? ORDER BY rank LIMIT ?').all('"'+term.replaceAll('"','""')+'"',limit)
 }finally{db.close()}
}
if(import.meta.main)for(const row of search(process.argv.slice(2).join(' ')))console.log(row.title+'\n  '+row.path)
