import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const page=readFileSync("dfy-grokbot.html","utf8");
const main=page.slice(page.indexOf("<body"));

// Dwad's standing rule (2026-10-14): key words are capitalized sitewide.
test("DFY Grok Bot headings, buttons, links and labels are in Title Case",()=>{
  const spots=/<(h[1-3]|summary|title|th|dt|figcaption|strong)[^>]*>([\s\S]*?)<\/\1>|<a [^>]*class="(?:btn[^"]*|gb-text-link)"[^>]*>([\s\S]*?)<\/a>|<nav[^>]*>([\s\S]*?)<\/nav>|<p class="gb-value">([^<]*)|<span class="gb-(?:bot-tag|file-label|status)">([^<]*)|<button type="button" id="tab-[^>]*>([\s\S]*?)<\/button>/g;
  for(const m of main.matchAll(spots)){
    const text=m.slice(2).filter(Boolean).join(" ").replace(/<[^>]*>/g," ").replace(/&\w+;/g," ");
    for(const w of text.match(/[A-Za-z][A-Za-z'’]*/g)||[])assert.match(w,/^[A-Z]/,`Title Case: "${text.trim()}"`);
  }
});

test("DFY Grok Bot body copy capitalizes key business terms and shows without captions",()=>{
  const body=main.replace(/<[^>]*>/g," ");
  assert.doesNotMatch(body,/\b(sales|accounting|marketing|operations|founders?|owners?)\b/,"key business terms in Title Case");
  assert.doesNotMatch(body,/\b(Sample|Fictional|[Mm]ade-up)\b/,"no caption labels");
  assert.doesNotMatch(page,/[–—]/,"no em or en dash");
});
