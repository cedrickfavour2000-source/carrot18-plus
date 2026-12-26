import assert from 'node:assert/strict';
import { browse, details, resolve, related, clearProviderCache } from './carrot18plus.js';

const card = (eid, slug, title, extra = '') => `<div class="thumb-block video"><div class="thumb"><a href="/video-${eid}/${slug}"><img data-src="https://thumb-cdn77.xnxx-cdn.com/${eid}.jpg"></a></div><div class="thumb-under"><p><a href="/video-${eid}/${slug}" title="${title}">${title}</a></p><p class="metadata">1.2M <span class="superfluous">99%</span> 16min <span class="video-hd"> - 720p </span></p></div>${extra}</div>`;
const searchHtml = card('abc123', 'sample-slug', 'Sample Video') + card('def456', 'second-slug', 'Second Video') + '<a href="/search/sample/1">2</a>';
const videoHtml = `<!doctype html><html><head><script type="application/ld+json">${JSON.stringify({
  '@type':'VideoObject', name:'Sample Video', description:'Sample description', duration:'PT00H16M00S',
  thumbnailUrl:['https://thumb-cdn77.xnxx-cdn.com/t.jpg'],
  contentUrl:'https://mp4-cdn77.xnxx-cdn.com/v.mp4?secure=abc==,1798303267'
})}</script></head><body>
<p class="metadata-row video-description">Sample description</p>
<div class="video-tags"><a class="is-keyword" href="/search/sample_tag">Sample Tag</a></div>
<script>html5player.setUploaderName('Sample Uploader');html5player.setVideoUrlLow('https://mp4-cdn77.xnxx-cdn.com/low.mp4?secure=abc==,1798303267');html5player.setVideoUrlHigh('https://mp4-cdn77.xnxx-cdn.com/high.mp4?secure=abc==,1798303267');html5player.setVideoHLS('https://hls-cdn77.xnxx-cdn.com/hls.m3u8');var video_related=[{"id":2,"eid":"rel789","u":"/video-rel789/related-slug","t":"Related Video","d":"5min","n":"1k","i":"https://thumb-cdn77.xnxx-cdn.com/r.jpg"}];</script></body></html>`;
const tagsHtml = `<a href="/tags/09">0–9</a><a href="/tags/a">A</a><a href="/tags/b">B</a>`;
const tagsA = `<a href="/search/sample_tag">Sample Tag</a><a href="/search/second_tag">Second Tag</a>`;
const modelsHtml = `<a href="/pornstar/sample_model">Sample Model</a><a href="/pornstar/sample_model">Sample Model</a><a href="/pornstars/1">2</a>`;
const profile = {nb_videos:60,nb_per_page:50,current_page:0,videos:[{eid:'modelvid',u:'/prof-video-click/upload/sample_model/abc/model-slug',t:'Model Video',d:'5min',n:'1k',i:'https://thumb-cdn77.xnxx-cdn.com/m.jpg'}]};

globalThis.host = { http: { json: async ({url, headers}) => {
  if (url.startsWith('https://r.jina.ai/')) {
    const target = url.slice('https://r.jina.ai/'.length);
    let html = searchHtml;
    if (target.includes('/video-')) html = videoHtml;
    else if (target.endsWith('/tags')) html = tagsHtml;
    else if (target.endsWith('/tags/a')) html = tagsA;
    else if (target.endsWith('/pornstars')) html = modelsHtml;
    else if (target.endsWith('/best')) html = searchHtml;
    else if (target.endsWith('/hits')) html = card('hit1', 'hit-slug', 'Hit Video');
    return {data:{html}};
  }
  if (url.includes('/porn-maker/sample_model/videos/best/')) return profile;
  throw new Error('Unexpected fixture URL: ' + url);
} } };

clearProviderCache();
const home = await browse({sourceInstanceId:'carrot18plus-test',parent:null});
assert.ok(home.sections.some(s=>s.title==='Best of the month'));
assert.ok(home.sections.some(s=>s.title==='Most viewed'));
assert.ok(home.items.some(x=>x.id==='carrot18plus:best'));
assert.ok(home.items.some(x=>x.id==='carrot18plus:tags'));
assert.ok(home.items.some(x=>x.id==='carrot18plus:pornstars'));

const search = await browse({sourceInstanceId:'carrot18plus-test',query:'sample'});
assert.equal(search.items.length,2);
assert.equal(search.items[0].id,'carrot18plus:abc123:sample-slug');
assert.equal(search.items[0].kind,'video');
assert.equal(search.items[0].artwork,'https://thumb-cdn77.xnxx-cdn.com/abc123.jpg');
assert.ok(search.nextCursor);

const info = await details({itemId:'carrot18plus:abc123:sample-slug'});
assert.equal(info.title,'Sample Video');
assert.equal(info.durationMs,960000);
assert.ok(info.versions.length>=1);
const stream = await resolve({itemId:'carrot18plus:abc123:sample-slug'});
assert.match(stream.url,/^https:\/\/mp4-cdn77\.xnxx-cdn\.com\//);
assert.equal(stream.mimeType,'video/mp4');
assert.equal(stream.canDownload,true);
assert.equal(stream.expiresAt,1798303267000);
const more = await related({sourceInstanceId:'carrot18plus-test',itemId:'carrot18plus:abc123:sample-slug'});
assert.equal(more.items.length,1);
assert.equal(more.items[0].title,'Related Video');

const tagLetters = await browse({sourceInstanceId:'carrot18plus-test',parent:'carrot18plus:tags'});
assert.ok(tagLetters.items.some(x=>x.id==='carrot18plus:tags:a'));
const tags = await browse({sourceInstanceId:'carrot18plus-test',parent:'carrot18plus:tags:a'});
assert.ok(tags.items.some(x=>x.id==='carrot18plus:tag:sample_tag'));
const models = await browse({sourceInstanceId:'carrot18plus-test',parent:'carrot18plus:pornstars'});
assert.equal(models.items[0].id,'carrot18plus:model:sample_model');
assert.ok(models.nextCursor);
const model = await browse({sourceInstanceId:'carrot18plus-test',parent:'carrot18plus:model:sample_model'});
assert.equal(model.items[0].id,'carrot18plus:modelvid:model-slug');
assert.ok(model.nextCursor);
console.log('Carrot 18+ v1.0.0 API v3 fixture tests passed.');
