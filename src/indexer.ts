import {createHash} from 'node:crypto';
import {existsSync, mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import type {Entry, Evidence} from './types';

// One token per code point makes even single-character and two-character
// searches exact phrases without relying on an installed Chinese tokenizer.
function tokens(text:string) {
  return Array.from(text.toLowerCase(), c => 'u' + c.codePointAt(0)!.toString(16)).join(' ');
}

// The host supplies an application-local cache path outside the vault.
export function syncIndex(dbFile:string, entries:Entry[]):{changed:number;removed:number} {
  mkdirSync(dirname(dbFile), {recursive:true});
  const db = new DatabaseSync(dbFile);
  try {
    db.exec(`BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS documents(path TEXT PRIMARY KEY, digest TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS evidence(id INTEGER PRIMARY KEY, path TEXT, date TEXT, line INTEGER, quote TEXT);
      CREATE INDEX IF NOT EXISTS evidence_path ON evidence(path);
      CREATE VIRTUAL TABLE IF NOT EXISTS diary_fts USING fts5(tokens, tokenize='ascii');`);
    const previous = new Map(db.prepare('SELECT path,digest FROM documents').all().map(r => [String(r.path),r.digest]));
    const removeTokens = db.prepare('DELETE FROM diary_fts WHERE rowid IN (SELECT id FROM evidence WHERE path=?)');
    const removeLines = db.prepare('DELETE FROM evidence WHERE path=?');
    const removeDoc = db.prepare('DELETE FROM documents WHERE path=?');
    function remove(path:string) {
      removeTokens.run(path);
      removeLines.run(path);
      removeDoc.run(path);
    }
    const addDoc = db.prepare('INSERT INTO documents VALUES (?,?)');
    const addLine = db.prepare('INSERT INTO evidence(path,date,line,quote) VALUES (?,?,?,?)');
    const addTokens = db.prepare('INSERT INTO diary_fts(rowid,tokens) VALUES (?,?)');
    let changed = 0;
    for (const {path,date,body,lines} of entries) {
      const digest = createHash('sha256').update(JSON.stringify([date,body,lines])).digest('hex');
      const old = previous.get(path);
      previous.delete(path);
      if (digest === old) continue;
      if (old !== undefined) remove(path);
      addDoc.run(path,digest);
      for (const {line,text} of lines) {
        const {lastInsertRowid} = addLine.run(path,date,line,text);
        addTokens.run(lastInsertRowid,tokens(text));
      }
      changed++;
    }
    for (const path of previous.keys()) remove(path);
    db.exec('COMMIT');
    return {changed,removed:previous.size};
  } finally {
    // Closing also rolls back an unfinished transaction.
    db.close();
  }
}

export function searchIndex(dbFile:string, query:string):Evidence[] {
  if (!query.trim() || !existsSync(dbFile)) return [];
  const db = new DatabaseSync(dbFile, {readOnly:true});
  try {
    const match = query.trim().split(/\s+/).map(term => `"${tokens(term)}"`).join(' AND ');
    const rows = db.prepare(`SELECT path,date,line,quote FROM diary_fts
      JOIN evidence ON evidence.id=diary_fts.rowid WHERE diary_fts MATCH ?`).all(match);
    return rows.map(r => ({path:String(r.path),date:String(r.date),line:Number(r.line),quote:String(r.quote)}))
      .sort((a,b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path) || a.line-b.line);
  } finally {
    db.close();
  }
}
