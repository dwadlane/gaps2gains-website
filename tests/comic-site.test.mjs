import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";

const pages={"/":"index.html","/about":"about.html","/case-studies":"case-studies.html","/free-assessment":"gapcheck.html","/call":"call.html","/privacy":"privacy.html","/terms":"terms.html"};
const routes=new Set([...Object.keys(pages),"/call","/privacy","/terms"]);
const read=f=>readFileSync(f,"utf8");

for(const [route,file] of Object.entries(pages)){
  const html=read(file);
  test(`${route}: CSP-safe, no third-party origins, no inline script or handlers`,()=>{
    assert.doesNotMatch(html,/fonts\.googleapis|fonts\.gstatic|cdn\./);
    assert.doesNotMatch(html,/\son[a-z]+="/);
    for(const m of html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/json)[^>]*>/g))assert.fail("inline script: "+m[0]);
  });
  test(`${route}: internal links and assets resolve`,()=>{
    for(const [,href] of html.matchAll(/href="(\/[^"#?]*)/g))if(!href.startsWith("/assets/"))assert.ok(routes.has(href)||href==="/","unknown route "+href);
    for(const [,src] of html.matchAll(/(?:src|href)="\/(assets\/[^"?#]+)/g))assert.ok(existsSync(src),"missing "+src);
  });
  test(`${route}: images keep their ratio and describe themselves`,()=>{
    for(const [img] of html.matchAll(/<img[^>]*>/g)){if(!/\ssrc="/.test(img))continue; // lightbox target, filled at runtime
    assert.match(img,/width="\d+"/);assert.match(img,/height="\d+"/);assert.match(img,/alt="/)}
  });
  test(`${route}: primary GapCheck and secondary call CTAs are present`,()=>{
    if(route!=="/free-assessment")assert.match(html,/href="\/free-assessment"/);
    assert.match(html,/href="\/call"/);
  });
}

test("images never stretch and motion respects reduced-motion",()=>{
  const css=read("assets/comic/comic.css");
  assert.match(css,/img\{max-width:100%;height:auto/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});
