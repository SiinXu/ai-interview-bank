# One-time (manual) translation of OUR text (UI, frameworks, curated approaches, curated stems) into 10 locales.
# Upstream question text is never translated or altered. Output: data/i18n.json (committed).
import json, os, re, sys, urllib.request, concurrent.futures as cf
from opencc import OpenCC
R = os.path.dirname(os.path.abspath(__file__)) + '/../data/'
ui = json.load(open(R+'ui.src.json')); fw = json.load(open(R+'frameworks.src.json')); cu = json.load(open(R+'curated.src.json'))
qs = {q['id']: q for q in json.load(open(R+'questions.json'))['questions']}
stems = {k: qs[k]['stem'] for k in cu if k in qs and qs[k]['lang'] == 'en'}
src = {'ui': ui['en'], 'fw': {k: v['en'] for k, v in fw.items()}, 'cu': {k: v['en'] for k, v in cu.items() if 'en' in v}, 'stem': stems}
NAMES = {'ja': 'Japanese', 'ko': 'Korean', 'ms': 'Malay', 'vi': 'Vietnamese', 'fr': 'French', 'es': 'Spanish', 'de': 'German'}
def call(lang):
    prompt = (f"Translate every string value in this JSON from English into natural, professional {NAMES[lang]} for a careers website about AI interview prep. "
              "Keep the JSON structure and keys exactly. Keep placeholders like {n} and {c} unchanged. Keep technical terms commonly left in English (RAG, LLM, KV cache, prompt, eval, A/B, p99, STAR, JSON, GPU, API, BM25, nDCG, recall@k, pass@k) as is when natural. "
              "Never use any Chinese characters (kanji is fine only for Japanese). Brand 'Incidental AI' stays in English. Return only JSON.\n\n" + json.dumps(src, ensure_ascii=False))
    body = json.dumps({'model': 'grok-4.20-0309-non-reasoning', 'messages': [{'role': 'user', 'content': prompt}], 'temperature': 0.2, 'response_format': {'type': 'json_object'}}).encode()
    req = urllib.request.Request('https://api.x.ai/v1/chat/completions', body, {'Authorization': 'Bearer ' + os.environ['XAI_API_KEY'], 'Content-Type': 'application/json'})
    out = json.loads(json.loads(urllib.request.urlopen(req, timeout=600).read())['choices'][0]['message']['content'])
    for sec in src:
        assert set(out[sec]) == set(src[sec]), (lang, sec)
    return lang, out
res = {'en': src}
cc = OpenCC('s2twp')
zh = {'ui': ui['zh'], 'fw': {k: v['zh'] for k, v in fw.items()}, 'cu': {k: v['zh'] for k, v in cu.items()}, 'stem': {}}
res['zh-cn'] = zh
conv = lambda o: {k: conv(v) for k, v in o.items()} if isinstance(o, dict) else [conv(x) for x in o] if isinstance(o, list) else cc.convert(o)
res['zh-tw'] = conv(zh)
with cf.ThreadPoolExecutor(7) as ex:
    for lang, out in ex.map(call, NAMES):
        res[lang] = out; print('ok', lang, file=sys.stderr)
json.dump(res, open(R+'i18n.json', 'w'), ensure_ascii=False, indent=1)
