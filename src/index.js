// Carrot 18+ — UniFiles Media Provider API v3.
// Public catalogue/pages only. No account/session handling, DRM defeat or access-control bypass.
const BASE = "https://www.xnxx.com";
const RELAY = "https://r.jina.ai/";
const PAGE = 36, MAX_PAGE = 2000, CACHE_LIMIT = 160;
const cache = new Map(), inFlight = new Map();

const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
const str = v => typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
const arr = v => Array.isArray(v) ? v : v == null ? [] : [v];
const enc = v => encodeURIComponent(str(v));
function cacheGet(k) { const h=cache.get(k);if(!h||h.until<=Date.now()){cache.delete(k);return null;}cache.delete(k);cache.set(k,h);return h.value; }
function cacheSet(k,v,ttl) { cache.set(k,{value:v,until:Date.now()+ttl});while(cache.size>CACHE_LIMIT)cache.delete(cache.keys().next().value); }

function decodeHtml(s) {
  return str(s)
    .replace(/&amp;/g,"&").replace(/&#0*39;|&#x27;/gi,"'").replace(/&quot;|&#0*34;/gi,'"')
    .replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&nbsp;/g," ")
    .replace(/&#x([0-9a-f]+);/gi,(_,x)=>String.fromCodePoint(parseInt(x,16)))
    .replace(/&#(\d+);/g,(_,x)=>String.fromCodePoint(Number(x)));
}
const stripTags = s => str(s).replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
const cleanText = s => decodeHtml(stripTags(s));
const abs = u => { u=str(u); if(!u)return ""; if(u.startsWith("//"))return "https:"+u; return /^https?:\/\//i.test(u)?u:""; };
function attr(open, name) {
  const m = str(open).match(new RegExp("\\b"+name+"\\s*=\\s*([\"'])([\\s\\S]*?)\\1","i"));
  return m ? decodeHtml(m[2]) : "";
}
function parseDurationMs(s) {
  const text = str(s);
  const iso = /^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i.exec(text);
  if (iso) return ((Number(iso[1]||0)*86400+Number(iso[2]||0)*3600+Number(iso[3]||0)*60+Number(iso[4]||0))*1000) || null;
  const mins = /(\d+)\s*min\b/i.exec(text) || /(\d+)\s*minutes?\b/i.exec(text);
  if (mins) return Number(mins[1])*60000;
  const clock = /(\d+):(\d{2})(?::(\d{2}))?/.exec(text);
  if (clock) return (Number(clock[1])*60+Number(clock[2]))*60000;
  return null;
}
function expiresAt(url) {
  const u = str(url);
  const m = /[?&]secure=[^,]*[,](\d{10,13})/.exec(u) || /[?&](?:expire|expires|exp)=(\d{10,13})/.exec(u) || /[,?&](\d{10,13})(?:&|$)/.exec(u);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isSafeInteger(n) && n > 0 ? (n < 1e12 ? n*1000 : n) : null;
}
function unwrap(r) {
  let d = r && r.data !== undefined ? r.data : r;
  if (d && d.data !== undefined && !Array.isArray(d.data)) d = d.data;
  return d || {};
}
function findHtml(v, depth = 0) {
  if (depth > 5 || v == null) return "";
  if (typeof v === "string") return (v.includes("<html") || v.includes("<div") || v.includes("<!doctype") || /<\/?[a-z][^>]*>/i.test(v)) ? v : "";
  if (typeof v === "object") {
    for (const k of ["html","content","contents","body","data","text"]) if (k in v) { const h=findHtml(v[k],depth+1); if(h)return h; }
    for (const x of Object.values(v)) { const h=findHtml(x,depth+1); if(h)return h; }
  }
  return "";
}
function httpJson(url, headers) {
  if (!globalThis.host || !host.http || !host.http.json) fail("connection_failed","UniFiles HTTP capability is unavailable");
  return host.http.json({url,method:"GET",headers:Object.assign({Accept:"application/json"},headers||{})});
}
async function fetchHtml(url) {
  const key = "html:"+url, hit = cacheGet(key); if (hit) return hit;
  if (inFlight.has(key)) return inFlight.get(key);
  const task = (async () => {
    // Use a native text fetch when a future host exposes one; otherwise use the JSON HTML relay.
    if (globalThis.host && host.http) {
      for (const method of ["text","string","raw"]) {
        if (typeof host.http[method] === "function") {
          try {
            const r = await host.http[method]({url,method:"GET",headers:{Accept:"text/html","User-Agent":"Mozilla/5.0"}});
            const h = findHtml(r);
            if (h) { cacheSet(key,h,30000); return h; }
            if (typeof r === "string" && r.length > 200) { cacheSet(key,r,30000); return r; }
          } catch (_) {}
        }
      }
    }
    const raw = await httpJson(RELAY + url, {Accept:"application/json","X-Return-Format":"html","X-No-Cache":"true"});
    const html = findHtml(raw);
    if (!html) fail("connection_failed","Carrot 18+ page returned no readable HTML");
    cacheSet(key,html,30000); return html;
  })();
  inFlight.set(key,task); try{return await task;}finally{inFlight.delete(key);}
}
function parseVideoHref(href) {
  const m = /^\/video-([A-Za-z0-9]+)\/([^?#]+)/.exec(str(href));
  if (!m) return null;
  return {eid:m[1], slug:m[2]};
}
function thumbnailFrom(block) {
  for (const im of block.matchAll(/<img\b[^>]*>/gi)) {
    const tag = im[0];
    const candidates = [attr(tag,"data-src"), attr(tag,"data-srcset"), attr(tag,"src")];
    for (const c of candidates) {
      const u = abs(c.split(/\s+/)[0]);
      if (u && !/blank\.gif|lightbox-blank/i.test(u)) return u;
    }
  }
  return "";
}
function findVideoAnchor(block) {
  let first = null;
  const re = /<a\b[^>]*href="(\/video-[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(block))) {
    const href = m[1], open = m[0].slice(0, m[0].indexOf(">")+1);
    const t = decodeHtml(attr(open,"title") || stripTags(m[2])).trim();
    if (!first) first = {href,title:t};
    if (t && !/^video$/i.test(t)) return {href,title:t};
  }
  return first;
}
function cardFromBlock(block, source) {
  if (/thumb-cat/.test(block.slice(0,260))) return null;
  const anchor = findVideoAnchor(block); if (!anchor) return null;
  const parsed = parseVideoHref(anchor.href); if (!parsed) return null;
  let title = anchor.title;
  if (!title) {
    const tm = /<a\b[^>]*class="[^"]*title[^"]*"[^>]*title="([^"]*)"/i.exec(block);
    title = tm ? decodeHtml(tm[1]).trim() : "";
  }
  title = title || parsed.eid;
  const metaNode = (block.match(/class="metadata"[\s\S]*?<\/div>/i) || block.match(/<p[^>]*class="metadata"[\s\S]*?<\/p>/i) || [""])[0];
  const meta = cleanText(metaNode);
  const durationMs = parseDurationMs(meta);
  const quality = (meta.match(/(\d{3,4})\s*p\b/i) || [])[1] || "";
  const views = (meta.match(/([0-9][0-9.,]*\s*[kKmM]?)\s*(?:<|$|\s)/) || [])[1] || "";
  const uploaderNode = (block.match(/href="\/(?:porn-maker|pornstar)\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i) || [])[1] || "";
  const uploader = cleanText(uploaderNode);
  const subtitle = [durationMs ? formatDuration(durationMs) : "", quality ? quality+"p" : "", views ? views.trim() : ""].filter(Boolean).join(" · ") || uploader || null;
  const id = "carrot18plus:"+parsed.eid+":"+parsed.slug;
  return {
    id, reference:{sourceInstanceId:source,itemId:id}, title, kind:"video", playbackModes:["video"],
    subtitle, artwork:thumbnailFrom(block)||null, artworkAspect:"wide", durationMs, playable:true, resumePositionMs:0
  };
}
function parseCards(html, source) {
  const starts = []; const re = /<div[^>]+class="[^"]*thumb-block[^"]*"/g; let m;
  while ((m = re.exec(html))) starts.push(m.index);
  const out = [], seen = new Set();
  for (let i=0;i<starts.length;i++) {
    const block = html.slice(starts[i], i+1<starts.length ? starts[i+1] : Math.min(html.length,starts[i]+7000));
    const item = cardFromBlock(block,source);
    if (item && !seen.has(item.id)) { seen.add(item.id); out.push(item); }
  }
  return out;
}
function formatDuration(ms) {
  if (!ms || ms < 0) return "";
  const sec = Math.round(ms/1000), h=Math.floor(sec/3600), m=Math.floor((sec%3600)/60), s=sec%60;
  return h ? `${h}h ${m}m` : `${m}:${String(s).padStart(2,"0")}`;
}
function folder(source, id, title, artwork) {
  return {id, reference:{sourceInstanceId:source,itemId:id}, title, kind:"collection", playbackModes:[], subtitle:null,
    artwork:artwork||null, artworkAspect:"wide", durationMs:null, playable:false, resumePositionMs:0};
}
function hrefs(html) {
  const out = [];
  for (const m of html.matchAll(/href="([^"]+)"/gi)) out.push(decodeHtml(m[1]));
  return out;
}
function hasPageLink(html, path) {
  const wanted = path.replace(/\/+$/,"");
  return hrefs(html).some(h => {
    const x = h.split("?")[0].split("#")[0].replace(/\/+$/,"");
    return x === wanted || x.endsWith(wanted);
  });
}
function readCursor(cursor, parent) {
  if (!cursor) return {page:1,base:null};
  if (cursor.length > 1200) fail("invalid_path","Cursor too large");
  let c; try{c=JSON.parse(cursor);}catch(_){fail("invalid_path","Invalid cursor");}
  if (!c || c.parent !== parent || !Number.isSafeInteger(c.page) || c.page < 1 || c.page > MAX_PAGE) fail("invalid_path","Cursor belongs to another catalogue");
  return {page:c.page,base:typeof c.base === "string" ? c.base : null};
}
function nextCursor(parent, page, base) {
  return JSON.stringify(base ? {parent,page:page+1,base} : {parent,page:page+1});
}
async function listingPage(source, basePath, page, parent, baseHint) {
  const path = page === 1 ? basePath : basePath+"/"+(page-1);
  const html = await fetchHtml(BASE+path);
  const items = parseCards(html,source);
  const base = baseHint || basePath;
  const next = hasPageLink(html, base+"/"+page) && items.length ? nextCursor(parent,page,base) : null;
  return {items,sections:[],nextCursor:next};
}
async function bestPage(source, parent, cursor) {
  const c = readCursor(cursor,parent);
  let base = c.base;
  let html;
  if (c.page === 1) {
    html = await fetchHtml(BASE+"/best");
    const m = /href="(\/best\/\d{4}-\d{2})\/\d+"/.exec(html) || /href="(\/best\/\d{4}-\d{2})"/.exec(html);
    base = m ? m[1] : "/best";
  } else {
    if (!base) base = "/best";
    html = await fetchHtml(BASE+base+"/"+(c.page-1));
  }
  const items = parseCards(html,source);
  const next = base !== "/best" && hasPageLink(html, base+"/"+c.page) && items.length ? nextCursor(parent,c.page,base) : null;
  return {items,sections:[],nextCursor:next};
}
async function hitsPage(source,parent,cursor) { const c=readCursor(cursor,parent);return listingPage(source,"/hits",c.page,parent); }
async function searchPage(source, query, parent, cursor) {
  const q = str(query).replace(/\s+/g," ").trim().slice(0,100);
  if (!q) return {items:[],sections:[],nextCursor:null};
  const c = readCursor(cursor,parent);
  const base = "/search/"+encodeURIComponent(q).replace(/%20/g,"+");
  return listingPage(source,base,c.page,parent);
}
async function tagsIndex(source) {
  const html = await fetchHtml(BASE+"/tags");
  const out=[], seen=new Set();
  for (const m of html.matchAll(/href="(\/tags\/([a-z0-9]+))"/gi)) {
    const slug=m[2].toLowerCase(); if(seen.has(slug))continue; seen.add(slug);
    out.push(folder(source,"carrot18plus:tags:"+slug,slug==="09"?"0–9":slug.toUpperCase()));
  }
  out.sort((a,b)=>a.title.localeCompare(b.title));
  return {items:out,sections:[],nextCursor:null};
}
async function tagsLetter(source, letter) {
  const slug=str(letter).toLowerCase().replace(/[^a-z0-9]/g,""); if(!slug)fail("invalid_path","Invalid tag letter");
  const html = await fetchHtml(BASE+"/tags/"+slug);
  const out=[], seen=new Set();
  for (const m of html.matchAll(/href="(\/search\/([^"?#]+))"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const tag=m[2]; if(!tag||seen.has(tag))continue; seen.add(tag);
    const title=cleanText(m[3])||decodeURIComponent(tag).replace(/[+_]/g," ");
    out.push(folder(source,"carrot18plus:tag:"+tag,title));
  }
  return {items:out,sections:[],nextCursor:null};
}
function modelCardFromHtml(block, source) {
  const anchor = /<a\b[^>]*href="(\/pornstar\/[^"?#]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
  if (!anchor) return null;
  const slug = anchor[1].split("/").pop();
  if (!slug) return null;
  let title = cleanText(anchor[2]);
  if (!title || /^document\.write|^\d[\d,.]*$/i.test(title)) title = "";
  if (!title) return null;
  const id = "carrot18plus:model:"+slug;
  return {id,reference:{sourceInstanceId:source,itemId:id},title,kind:"collection",playbackModes:[],subtitle:null,artwork:null,artworkAspect:"square",durationMs:null,playable:false,resumePositionMs:0};
}
function parseModels(html,source) {
  const starts=[],re=/<div[^>]+class="[^"]*(?:thumb-block|model|pornstar)[^"]*"/gi;let m;
  // Parse anchors directly; several cards per page may repeat the same model link.
  const bySlug=new Map();
  for (const a of html.matchAll(/<a\b[^>]*href="(\/pornstar\/[^"?#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const slug=a[1].split("/").pop(); if(!slug)continue;
    const title=cleanText(a[2]);
    if(!title || /^document\.write|^\d[\d,.]*$/i.test(title))continue;
    if(!bySlug.has(slug)) bySlug.set(slug,{id:"carrot18plus:model:"+slug,reference:{sourceInstanceId:source,itemId:"carrot18plus:model:"+slug},title,kind:"collection",playbackModes:[],subtitle:null,artwork:null,artworkAspect:"square",durationMs:null,playable:false,resumePositionMs:0});
  }
  return [...bySlug.values()];
}
async function pornstarsPage(source,parent,cursor) {
  const c=readCursor(cursor,parent);
  const path=c.page===1?"/pornstars":"/pornstars/"+(c.page-1);
  const html=await fetchHtml(BASE+path);
  const items=parseModels(html,source);
  const next=hasPageLink(html,"/pornstars/"+c.page)&&items.length?nextCursor(parent,c.page,null):null;
  return {items,sections:[],nextCursor:next};
}
function modelVideoCard(v,source) {
  const eid=str(v.eid||v.id||""); if(!eid)return null;
  const rawU=str(v.u||"");
  let slug="video";
  const pm=/\/video-[^/]+\/([^/?#]+)/.exec(rawU);
  if(pm)slug=pm[1]; else {const parts=rawU.split("/").filter(Boolean);if(parts.length)slug=parts[parts.length-1];}
  const title=str(v.tf||v.t||v.title||eid);
  const id="carrot18plus:"+eid+":"+slug;
  const durationMs=parseDurationMs(str(v.d||""));
  const subtitle=[durationMs?formatDuration(durationMs):"",str(v.n||"")].filter(Boolean).join(" · ")||null;
  return {id,reference:{sourceInstanceId:source,itemId:id},title,kind:"video",playbackModes:["video"],subtitle,
    artwork:abs(v.i)||abs(v.il)||abs(v.ia)||null,artworkAspect:"wide",durationMs,playable:true,resumePositionMs:0};
}
async function modelPage(source,slug,parent,cursor) {
  const clean=str(slug).replace(/[^A-Za-z0-9._-]/g,""); if(!clean)fail("invalid_path","Invalid model id");
  const c=readCursor(cursor,parent);
  const raw=await httpJson(BASE+"/porn-maker/"+encodeURIComponent(clean)+"/videos/best/"+(c.page-1));
  const d=unwrap(raw);
  const videos=arr(d.videos).map(v=>modelVideoCard(v,source)).filter(Boolean);
  const per=Number(d.nb_per_page)||50, total=Number(d.nb_videos)||0;
  const next=c.page*per<total&&videos.length?nextCursor(parent,c.page,null):null;
  return {items:videos,sections:[],nextCursor:next};
}
async function home(source) {
  const [bestHtml,hitsHtml]=await Promise.all([
    fetchHtml(BASE+"/best").catch(()=>""), fetchHtml(BASE+"/hits").catch(()=>"")
  ]);
  const items=[],sections=[],seen=new Set();
  const addRow=(title,html)=>{const cards=parseCards(html,source),row=[];for(const c of cards){if(seen.has(c.id))continue;seen.add(c.id);items.push(c);row.push(c.id);}if(row.length)sections.push({title,itemIds:row});};
  addRow("Best of the month",bestHtml); addRow("Most viewed",hitsHtml);
  if(!items.length) fail("connection_failed","Carrot 18+ catalogue is unreachable");
  const folders=[folder(source,"carrot18plus:best","Best of the month"),folder(source,"carrot18plus:hits","Most viewed"),folder(source,"carrot18plus:tags","All tags (A–Z)"),folder(source,"carrot18plus:pornstars","Pornstars & models")];
  items.push(...folders); sections.push({title:"Browse all",itemIds:folders.map(f=>f.id)});
  return {items,sections,nextCursor:null};
}
function parseVideoPage(html, source) {
  let ld = null;
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { const j=JSON.parse(m[1]); if (j && String(j["@type"]||"").includes("VideoObject")) { ld=j; break; } } catch (_) {}
  }
  const metaTitle = (html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]*)"/i)||[])[1] || (html.match(/<meta[^>]+content="([^"]*)"[^>]+property="og:title"/i)||[])[1];
  const title = cleanText(ld?.name || (html.match(/html5player\.setVideoTitle\(['"]([^'"]+)['"]\)/)||[])[1] || metaTitle || "Carrot 18+ video");
  const descNode = (html.match(/<p[^>]*class="[^"]*video-description[^"]*"[^>]*>([\s\S]*?)<\/p>/i)||[])[1] || "";
  const description = cleanText(descNode) || (ld?.description && cleanText(ld.description) !== title ? cleanText(ld.description) : "");
  const uploader = cleanText((html.match(/html5player\.setUploaderName\(['"]([^'"]+)['"]\)/)||[])[1] || (html.match(/href="\/(?:porn-maker|pornstar)\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i)||[])[1] || "");
  const durationMs = parseDurationMs(ld?.duration) || (()=>{const s=(html.match(/<meta[^>]+property="og:duration"[^>]+content="(\d+)"/i)||[])[1];return s?Number(s)*1000:null;})() || parseDurationMs((html.match(/class="[^"]*metadata[^"]*"[^>]*>([\s\S]*?)<\/span>/i)||[])[1]||"");
  const thumb = abs(arr(ld?.thumbnailUrl)[0]) || abs((html.match(/html5player\.setThumbUrl169?\(['"]([^'"]+)['"]\)/)||[])[1]) || abs((html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]*)"/i)||[])[1]) || null;
  const streams=[],seenUrl=new Set();
  const add=(url,quality,mime)=>{url=str(url).replace(/\\\//g,"/");if(!/^https?:\/\//i.test(url)||seenUrl.has(url))return;seenUrl.add(url);streams.push({url,quality,mimeType:mime,expiresAt:expiresAt(url)});};
  add((html.match(/html5player\.setVideoUrlHigh\(['"]([^'"]+)['"]\)/)||[])[1],"HD","video/mp4");
  add((html.match(/html5player\.setVideoUrlLow\(['"]([^'"]+)['"]\)/)||[])[1],"SD","video/mp4");
  add(ld?.contentUrl,"MP4","video/mp4");
  add((html.match(/html5player\.setVideoHLS\(['"]([^'"]+)['"]\)/)||[])[1],"HLS","application/vnd.apple.mpegurl");
  streams.sort((a,b)=>{const rank=s=>/^HD$/i.test(s.quality)?5:/^MP4$/i.test(s.quality)?4:/^SD$/i.test(s.quality)?3:2;return rank(b)-rank(a);});
  const related=[];
  const relMatch=/var\s+video_related\s*=\s*(\[[\s\S]*?\]);/.exec(html);
  if(relMatch){try{for(const v of JSON.parse(relMatch[1])){const item=modelVideoCard({...v,eid:v.eid||v.id},source);if(item)related.push(item);}}catch(_){}}
  const tags=[];
  for(const m of html.matchAll(/<a[^>]+class="[^"]*is-keyword[^"]*"[^>]+href="\/search\/([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)){const t=cleanText(m[2]);if(t&&!tags.includes(t))tags.push(t);}
  return {title,description,uploader,durationMs,artwork:thumb,streams,related,tags};
}
function itemParts(itemId) {
  const m=/^carrot18plus:([A-Za-z0-9]+):(.+)$/.exec(str(itemId));
  if(!m)fail("invalid_path","Invalid Carrot 18+ video reference");
  return {eid:m[1],slug:m[2]};
}
async function videoPage(p) {
  const url=BASE+"/video-"+encodeURIComponent(p.eid)+"/"+p.slug;
  const html=await fetchHtml(url);
  return parseVideoPage(html,null);
}
export async function details({itemId}) {
  const p=itemParts(itemId), v=await videoPage(p);
  const facts=[v.uploader?"Uploader: "+v.uploader:"",v.tags.length?"Tags: "+v.tags.slice(0,12).join(", "):""].filter(Boolean).join(" · ");
  return {title:v.title,summary:[facts,v.description].filter(Boolean).join("\n\n")||null,durationMs:v.durationMs,
    versions:v.streams.map((s,i)=>({index:i+1,title:s.quality,streams:[]}))};
}
export async function resolve({itemId,options={}}) {
  if(options.mode&&options.mode!=="video")fail("unsupported","Carrot 18+ videos play as video");
  const p=itemParts(itemId), v=await videoPage(p);
  if(!v.streams.length)fail("unsupported","Carrot 18+ returned no directly playable stream for this video");
  const n=options.mediaIndex?Number(options.mediaIndex)-1:0, s=v.streams[n]||v.streams[0];
  if(!s)fail("unsupported","That quality is not available");
  return {url:s.url,mimeType:s.mimeType,durationMs:v.durationMs,canDownload:s.mimeType==="video/mp4",expiresAt:s.expiresAt};
}
export async function related({sourceInstanceId,itemId,cursor=null}) {
  const p=itemParts(itemId), v=await videoPage(p);
  const items=v.related.map(x=>({...x,reference:{sourceInstanceId,itemId:x.id}}));
  return {items,sections:[],nextCursor:null};
}
export async function browse({sourceInstanceId:source,parent=null,query=null,cursor=null}) {
  if (query !== null && str(query)) return searchPage(source,query,"search:"+str(query),cursor);
  if (parent === null) return home(source);
  if (parent === "carrot18plus:best") return bestPage(source,parent,cursor);
  if (parent === "carrot18plus:hits") return hitsPage(source,parent,cursor);
  if (parent === "carrot18plus:tags") return tagsIndex(source);
  if (parent.startsWith("carrot18plus:tags:")) return tagsLetter(source,parent.slice(18));
  if (parent.startsWith("carrot18plus:tag:")) return searchPage(source,parent.slice(17),parent,cursor);
  if (parent === "carrot18plus:pornstars") return pornstarsPage(source,parent,cursor);
  if (parent.startsWith("carrot18plus:model:")) return modelPage(source,parent.slice(19),parent,cursor);
  fail("invalid_path","Unknown Carrot 18+ catalogue location");
}
export function clearProviderCache(){cache.clear();inFlight.clear();}
