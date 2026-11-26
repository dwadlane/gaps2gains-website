import {cp,mkdir,rm} from "node:fs/promises";

// The identity study is local review material, not a production route.
const pages=["index.html","gapcheck.html","results.html","gapmap.html","case-studies.html","about.html","privacy.html","terms.html","call.html"];

await rm("dist",{recursive:true,force:true});
await mkdir("dist/server",{recursive:true});
await mkdir("dist/client",{recursive:true});

await cp("server","dist/server",{recursive:true});
await cp("shared","dist/shared",{recursive:true});
await cp("shared","dist/client/shared",{recursive:true});
await cp("assets","dist/client/assets",{recursive:true});
for(const page of pages)await cp(page,`dist/client/${page}`);
for(const file of ['robots.txt','sitemap.xml','404.html','favicon.svg'])await cp(file,`dist/client/${file}`);
