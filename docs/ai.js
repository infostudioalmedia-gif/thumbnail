/* فهم السياق + برومبت الذكاء الاصطناعي + صور مرجعية — يعتمد على app.js (S, $, seek, hiFrame, pickExtras, keywords, STYLES) */
const HUE_AR = ['أحمر', 'برتقالي', 'أصفر', 'أصفر مخضر', 'أخضر', 'أخضر مزرق', 'سماوي', 'أزرق فاتح', 'أزرق', 'بنفسجي', 'وردي/ماجنتا', 'وردي محمر'];
const HUE_EN = ['red', 'orange', 'yellow', 'lime green', 'green', 'teal', 'cyan', 'azure blue', 'blue', 'violet', 'magenta', 'rose pink'];
const TOPIC_EN = {
  'ألبان': 'fresh dairy products (milk bottles, yogurt, soft cheese)', 'أجبان': 'artisan cheese varieties and cheese-making',
  'تصنيع': 'a modern food-processing plant with stainless-steel tanks and production lines', 'معدات': 'industrial dairy processing machinery',
  'تحليل': 'a quality-control laboratory with sample testing', 'بسترة': 'pasteurization equipment and temperature control panels',
  'نمو': 'business growth, success and upward momentum', 'جودة': 'quality assurance, hygiene standards and certified food safety',
};
const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

/* ---------- 1) فهم السياق من الـ100 لقطة (محلياً، بدون إرسال أي شيء) ---------- */
function buildContext() {
  const C = S.cands, n = C.length, avg = f => C.reduce((a, c) => a + f(c), 0) / n;
  const bright = avg(c => c.feat.bright), contrast = avg(c => c.feat.contrast);
  const hue = Array(12).fill(0), rgb = Array(36).fill(0), neutral = [0, 0, 0];
  C.forEach(c => { for (let k = 0; k < 12; k++) hue[k] += c.feat.hue[k]; for (let k = 0; k < 36; k++) rgb[k] += c.feat.hueRGB[k]; for (let k = 0; k < 3; k++) neutral[k] += c.feat.neutral[k]; });
  const chroma = hue.reduce((a, b) => a + b, 0), vivid = chroma / n;
  const palette = hue.map((v, k) => ({ k, v })).sort((a, b) => b.v - a.v).filter(o => o.v / Math.max(chroma, 1e-9) > .12).slice(0, 3)
    .map(o => ({ ar: HUE_AR[o.k], en: HUE_EN[o.k], hex: hex([rgb[o.k * 3] / o.v, rgb[o.k * 3 + 1] / o.v, rgb[o.k * 3 + 2] / o.v]) }));
  const nsum = neutral[0] + neutral[1] + neutral[2];
  const dominantNeutral = nsum / n > .4 ? ['داكن', 'رمادي/محايد', 'فاتح/أبيض'][neutral.indexOf(Math.max(...neutral))] : '';
  const motion = avg(c => c.feat.motion);
  const variety = motion < .04 ? 'منخفض' : motion < .12 ? 'متوسط' : 'عالٍ';
  const wsum = C.reduce((a, c) => a + c.score, 0);
  const fx = C.reduce((a, c) => a + c.feat.edge[0] * c.score, 0) / wsum, fy = C.reduce((a, c) => a + c.feat.edge[1] * c.score, 0) / wsum;
  const side = fx < .42 ? 'left' : fx > .58 ? 'right' : 'center', sideAr = { left: 'يسار الكادر', right: 'يمين الكادر', center: 'منتصف الكادر' }[side];
  const light = bright < .3 ? 'dark and moody' : bright > .62 ? 'bright and airy' : 'balanced natural';
  const lightAr = bright < .3 ? 'إضاءة داكنة' : bright > .62 ? 'إضاءة ساطعة' : 'إضاءة متوازنة';
  const orient = S.vw >= S.vh ? 'أفقي' : 'رأسي';
  S.ctx = { bright, contrast, vivid, palette, dominantNeutral, variety, side, sideAr, light, lightAr, orient, dur: S.dur, fx, fy };
  return S.ctx;
}
function renderContext() {
  const c = S.ctx, box = $('ctxbox'); box.classList.remove('hide');
  const sw = c.palette.map(p => `<span class="sw"><i style="background:${p.hex}"></i>${p.ar}</span>`).join('') || '—';
  box.innerHTML = `<b>🧠 فهم السياق (من ${S.cands.length} لقطة):</b><br>` +
    `الإضاءة: <b>${c.lightAr}</b> · التباين: <b>${c.contrast > .26 ? 'عالٍ' : c.contrast > .16 ? 'متوسط' : 'هادئ'}</b> · الألوان: <b>${c.vivid > .22 ? 'زاهية' : c.vivid > .1 ? 'متوسطة' : 'هادئة'}</b><br>` +
    `الألوان الغالبة: ${sw}${c.dominantNeutral ? ' · درجة محايدة: <b>' + c.dominantNeutral + '</b>' : ''}<br>` +
    `تنوّع المشاهد: <b>${c.variety}</b> · اتجاه الفيديو: <b>${c.orient}</b> · مدته: <b>${Math.round(c.dur)} ث</b><br>` +
    `العناصر المهمة غالباً في: <b>${c.sideAr}</b>`;
}
window.onAnalyzed = () => { buildContext(); renderContext(); };

/* ---------- 2) بناء البرومبت ---------- */
function formState() {
  const title = $('title').value.trim(), subtitle = $('subtitle').value.trim(), kwv = $('kw').value.trim();
  const kws = kwv === '-' ? [] : keywords(title + ' ' + subtitle, kwv);
  return { title, subtitle, kws, style: STYLES[Math.max(0, lastStyle)].name, tool: $('ptool').value, fmt: $('pfmt').value, noText: $('pnotext').value === '1' };
}
function topicScene(kws) {
  const parts = kws.map(k => TOPIC_EN[k]).filter(Boolean);
  return parts.length ? parts.slice(0, 2).join(' and ') : 'the main subject shown in the reference frames';
}
function enPrompt(kind, f, ctx) {
  const ratio = kind === 'land' ? '16:9' : '9:16', where = ctx.side === 'right' ? 'on the right' : ctx.side === 'left' ? 'on the left' : 'in the center';
  const space = kind === 'story' ? 'the upper third (below the top UI safe zone)' : (ctx.side === 'right' ? 'the left side' : 'the right side');
  const pal = ctx.palette.map(p => p.en).join(', ') || 'natural tones';
  const base = [
    `${kind === 'land' ? 'YouTube thumbnail' : 'vertical Instagram/TikTok story cover'}, ${ratio}, for an Arabic video${f.title ? ` titled "${f.title}"` : ''}${f.subtitle ? ` (${f.subtitle})` : ''}`,
    `subject: ${topicScene(f.kws)}, grounded in the attached reference frames (keep the real setting, equipment and people recognizable)`,
    `main focal subject ${where}, sharp focus, shallow depth of field`,
    `lighting: ${ctx.light}${ctx.contrast > .26 ? ', high contrast' : ''}`,
    `color palette: video tones (${pal}) blended with brand colors deep navy #0F194F to blue #1F5194 gradient and mint-turquoise #48FFE5 accents, white highlights`,
    `style: clean modern corporate-editorial design, geometric rounded shapes, subtle grid and dot motifs, polished 3D depth, ultra-detailed, 4K`,
    f.noText ? `leave clean negative space for a large bold Arabic title in ${space}; do not render any text, letters or logos`
      : `render the Arabic title "${f.title}" in a heavy rounded graphic Arabic typeface with kashida stretching and a layered ${f.style} outline, placed in ${space}, right-aligned, perfectly spelled`,
    kind === 'story' ? 'keep important content away from the top 13% and bottom 18% of the frame' : 'keep key content away from the bottom-right corner (video timestamp)',
  ];
  if (f.tool === 'midjourney') return base.join(', ') + ` --ar ${ratio} --style raw`;
  if (f.tool === 'generic') return base.join('. ') + '.';
  return `Create an image: ${base.join('. ')}. Aspect ratio ${ratio}.`;
}
function arPrompt(f, ctx) {
  const k = f.kws.length ? f.kws.join('، ') : 'مصنع الألبان';
  return `صمّم ثمبنيل ${f.fmt === 'story' ? 'ستوري طولي 9:16' : f.fmt === 'land' ? 'يوتيوب 16:9' : 'ليوتيوب (16:9) وستوري (9:16)'} لفيديو${f.title ? ` عنوانه «${f.title}»` : ''}${f.subtitle ? ` (${f.subtitle})` : ''}. ` +
    `الموضوع: ${k}، بالاعتماد على الصور المرجعية المرفقة. الإضاءة: ${ctx.lightAr}، والعنصر الرئيسي في ${ctx.sideAr}. ` +
    `الألوان: ${ctx.palette.map(p => p.ar).join('، ') || 'ألوان الفيديو'} مع ألوان هوية رؤية (كحلي #0F194F وأزرق #1F5194 وتركواز #48FFE5). ` +
    (f.noText ? 'اترك مساحة فاضية للعنوان ولا تكتب أي نص داخل الصورة.' : `اكتب العنوان بخط عربي عريض ممدود بستايل طبقات (${f.style}).`);
}
const NEG = 'logos, watermarks, random text, misspelled or garbled letters, extra fingers, distorted faces or hands, clutter, low resolution, blurry, oversaturated, cropped subject';

/* ---------- 3) صور مرجعية مقترحة ---------- */
async function refFrames(n = 4) {
  const chosen = S.cands[S.sel], gap = Math.max(3, S.dur * .08), taken = [chosen.t], picks = [chosen];
  for (const c of S.cands.slice().sort((a, b) => b.score - a.score)) { if (picks.length >= n) break; if (taken.every(t => Math.abs(c.t - t) >= gap)) { picks.push(c); taken.push(c.t); } }
  const out = [];
  for (const c of picks) {
    await seek(S.video, c.t); const sc = Math.min(1, 1024 / S.video.videoWidth), cv = document.createElement('canvas');
    cv.width = Math.round(S.video.videoWidth * sc); cv.height = Math.round(S.video.videoHeight * sc); cv.getContext('2d').drawImage(S.video, 0, 0, cv.width, cv.height);
    out.push({ t: c.t, cv });
  }
  return out;
}
const toBlob = cv => new Promise(r => cv.toBlob(r, 'image/jpeg', .9));

async function generatePrompts() {
  $('genp').disabled = true; $('pmsg').textContent = 'بنجهّز البرومبت والصور المرجعية…';
  try {
    const ctx = S.ctx || buildContext(), f = formState();
    const parts = []; if (f.fmt !== 'story') parts.push(['YouTube 16:9', enPrompt('land', f, ctx)]); if (f.fmt !== 'land') parts.push(['Story 9:16', enPrompt('story', f, ctx)]);
    $('pen').value = parts.map(([n, t]) => (parts.length > 1 ? `### ${n}\n` : '') + t).join('\n\n');
    $('par').value = arPrompt(f, ctx); $('pneg').value = NEG;
    $('plabel').textContent = `· للأداة: ${$('ptool').selectedOptions[0].textContent}`;
    const refs = await refFrames(4); S.refs = refs; const box = $('refs'); box.innerHTML = '';
    for (let i = 0; i < refs.length; i++) {
      const b = await toBlob(refs[i].cv), url = URL.createObjectURL(b), fig = document.createElement('figure');
      fig.innerHTML = `<img src="${url}"><a href="${url}" download="${S.stem}_ref${i + 1}_${refs[i].t.toFixed(0)}s.jpg">⬇ مرجع ${i + 1} · ${refs[i].t.toFixed(0)}ث</a>`; box.appendChild(fig);
    }
    $('pout').classList.remove('hide'); $('pmsg').textContent = 'تم ✔ انسخ البرومبت وارفع الصور المرجعية في أداة التوليد.';
  } catch (e) { $('pmsg').textContent = e.message; console.error(e); }
  $('genp').disabled = false;
}
$('genp').onclick = generatePrompts;
$('refall').onclick = () => document.querySelectorAll('#refs a').forEach((a, i) => setTimeout(() => a.click(), i * 400));
const copy = (id, btn) => { const t = $(id); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.resolve(document.execCommand('copy'))).then(() => { const o = btn.textContent; btn.textContent = '✔ اتنسخ'; setTimeout(() => btn.textContent = o, 1400); }); };
$('cpen').onclick = e => copy('pen', e.target); $('cpar').onclick = e => copy('par', e.target);
['ptool', 'pfmt', 'pnotext'].forEach(id => $(id).addEventListener('change', () => { if (!$('pout').classList.contains('hide')) generatePrompts(); }));
window.onRendered = () => { $('c4').classList.remove('hide'); if (!$('pout').classList.contains('hide')) generatePrompts(); };

/* ---------- 4) تحليل أعمق بـ Claude (اختياري — بمفتاح المستخدم) ---------- */
const AKEY = 'rooya_claude_key';
try { const k = localStorage.getItem(AKEY); if (k) { $('akey').value = k; $('akeep').checked = true; } } catch (e) { }
const CLAUDE_TASK = `You are an art director for Rooya Dairy Solutions (Egyptian dairy-industry education & consulting; brand: deep navy #0F194F, blue #1F5194, mint #48FFE5).
You get up to 6 frames sampled from one video plus its planned thumbnail text. Understand what the video is about and what is visually happening, then write thumbnail art direction.
Reply with ONE JSON object ONLY (no markdown), keys exactly:
{"summary_ar": string (2-3 sentences Arabic: what the video shows),
 "setting_ar": string, "subjects_ar": [string], "mood_ar": string, "dominant_colors": [string "name #hex"],
 "best_frame": number (1-based index of the strongest frame for a thumbnail),
 "concepts": [{"name_ar": string, "idea_ar": string, "prompt_en": string} x3],
 "prompt_en_landscape": string (image-generation prompt, 16:9, English, concrete and visual),
 "prompt_en_story": string (same for 9:16),
 "prompt_ar": string (Arabic brief of the same),
 "negative_en": string}
Rules: base everything on what is really visible in the frames; keep real equipment/people recognizable; reserve clean negative space for the Arabic title when "no_text" is true, otherwise ask for the exact Arabic title; apply brand colors; no logos or invented brand names.`;
async function askClaude() {
  const key = $('akey').value.trim(); if (!key) { $('amsg').textContent = 'الصق مفتاح Claude API الأول'; return; }
  try { if ($('akeep').checked) localStorage.setItem(AKEY, key); else localStorage.removeItem(AKEY); } catch (e) { }
  $('aask').disabled = true; $('amsg').textContent = 'بنجهّز اللقطات ونبعتها للتحليل…'; $('aout').innerHTML = '';
  try {
    const refs = S.refs && S.refs.length >= 4 ? S.refs : await refFrames(4), extra = pickExtras(S.cands[S.sel], 2), shots = refs.map(r => r.cv).concat(extra).slice(0, 6);
    const content = [];
    for (const cv of shots) { const c = document.createElement('canvas'), sc = Math.min(1, 640 / cv.width); c.width = Math.round(cv.width * sc); c.height = Math.round(cv.height * sc); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', .8).split(',')[1] } }); }
    const f = formState();
    content.push({ type: 'text', text: CLAUDE_TASK + '\n\nInput: ' + JSON.stringify({ title: f.title, subtitle: f.subtitle, keywords: f.kws, no_text: f.noText, title_style: f.style, local_analysis: { lighting: S.ctx.light, palette: S.ctx.palette.map(p => p.en), variety: S.ctx.variety, focus_side: S.ctx.side } }) });
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: 'claude-opus-5-5', max_tokens: 12000, messages: [{ role: 'user', content }] }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(res.status === 401 ? 'المفتاح غير صحيح أو منتهي' : res.status === 429 ? 'تجاوزت حد الاستخدام، جرّب بعد شوية' : (data.error && data.error.message) || ('خطأ ' + res.status));
    if (data.stop_reason === 'refusal') throw new Error('Claude رفض التحليل لهذا المحتوى — استخدم البرومبت المحلي فوق.');
    const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n'), m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('الرد مش بصيغة مفهومة، جرّب تاني');
    const j = JSON.parse(m[0]);
    $('aout').innerHTML = `<div class="cc"><b>الملخص:</b> ${esc(j.summary_ar)}<br><b>المكان:</b> ${esc(j.setting_ar)} · <b>المزاج:</b> ${esc(j.mood_ar)}<br><b>العناصر:</b> ${(j.subjects_ar || []).map(esc).join('، ')}<br><b>أفضل لقطة للثمبنيل:</b> رقم ${esc(String(j.best_frame))} من اللقطات المبعوتة</div>` +
      (j.concepts || []).map((c, i) => `<div class="cc"><b>فكرة ${i + 1}: ${esc(c.name_ar)}</b><br>${esc(c.idea_ar)}<br><button class="btn sm line cpc" data-i="${i}" type="button" style="margin-top:6px">📋 انسخ برومبت الفكرة</button></div>`).join('');
    $('aout').querySelectorAll('.cpc').forEach(b => b.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(j.concepts[+b.dataset.i].prompt_en); b.textContent = '✔ اتنسخ'; });
    const ep = [j.prompt_en_landscape && ($('pfmt').value !== 'story') ? '### YouTube 16:9\n' + j.prompt_en_landscape : '', j.prompt_en_story && ($('pfmt').value !== 'land') ? '### Story 9:16\n' + j.prompt_en_story : ''].filter(Boolean).join('\n\n');
    if (ep) { $('pen').value = ep; if (j.prompt_ar) $('par').value = j.prompt_ar; if (j.negative_en) $('pneg').value = j.negative_en; $('plabel').textContent = '· من تحليل Claude'; $('pout').classList.remove('hide'); }
    $('amsg').textContent = 'تم ✔ البرومبت فوق اتحدّث بتحليل Claude.';
  } catch (e) { $('amsg').textContent = e.message; console.error(e); }
  $('aask').disabled = false;
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
$('aask').onclick = askClaude;
