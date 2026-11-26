import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";

// Local/test adapter for the small D1 API surface the real Worker uses.
// SQL is executed by SQLite, not pattern-matched by a mock.
export function createDatabase(filename=":memory:") {
  const sqlite=new DatabaseSync(filename);
  sqlite.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
  sqlite.exec(readFileSync(new URL("../schema.sql",import.meta.url),"utf8"));
  sqlite.exec(readFileSync(new URL("../drizzle/0001_lead_outbox.sql",import.meta.url),"utf8"));
  const statements=[];
  function prepare(sql,values=[]) {
    const run=()=>{
      statements.push(sql);
      const stmt=sqlite.prepare(sql);
      if(stmt.columns().length){const results=stmt.all(...values);return{success:true,meta:{changes:Number(sqlite.prepare("SELECT changes() AS n").get().n)},results}}
      const result=stmt.run(...values);
      return{success:true,meta:{changes:Number(result.changes)},results:[]};
    };
    return{bind:(...args)=>prepare(sql,args),run:async()=>run(),all:async()=>run(),first:async()=>run().results[0]||null,_run:run};
  }
  return{
    prepare,statements,sqlite,
    async batch(items){sqlite.exec("BEGIN");try{const results=items.map(item=>item._run());sqlite.exec("COMMIT");return results}catch(error){sqlite.exec("ROLLBACK");throw error}},
    get records(){return new Map(sqlite.prepare("SELECT * FROM leads").all().map(r=>[r.id,[r.id,r.created_at,r.name,r.email,r.company,r.score,r.qualified,r.payload]]))},
    close(){sqlite.close()}
  };
}
