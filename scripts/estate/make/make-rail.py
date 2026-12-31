# 台鐵、高鐵的路線：照開放街圖的軌道，從一站走到下一站，走過的才畫 → data/rail.json、data/hsr.json（格式跟 make-lines.mjs 的 metro.json 一樣，顏色由網頁決定）
#   lines 一條線一筆 { n 名稱, d [[x,z, 差, 差…]…], at 可以掛名牌的地方 [x,z,…] }，公尺；stops 一站一筆 [站名, x, z, 哪幾條線]，一單位 100 公尺
# 用法：python estate/make/make-rail.py <taiwan.osm.pbf> <make-poi.mjs 的原始檔資料夾>（要 osmium、numpy、scipy，跟 make-walk.py 同一個環境）。車站的名單換了就重跑
import csv, heapq, json, math, re, sys
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np, osmium
from scipy.spatial import cKDTree
KEPT = Path(__file__).parents[3] / 'shared/data/estate'; K = 1113.2; COS = math.cos(23.8 * math.pi / 180)  # 跟 make-blocks.mjs 同一個投影
NAME = [('阿里山', '阿里山林鐵'), ('祝山', '阿里山林鐵'), ('臺中線', '山線'), ('海岸線', '海線'), ('台東線', '台東線'), ('臺東線', '台東線'), ('縱貫|共用', '縱貫線'), ('宜蘭', '宜蘭線'), *((n, n) for n in '北迴線 南迴線 屏東線 平溪線 深澳線 內灣線 六家線 集集線 沙崙線 成追線'.split())]
EXTRA = {'': 1, 'crossover': 3}  # 換軌的岔線、側線、機廠不是不能走，是能不走就不走

ways = {'rail': [], 'hsr': []}
for o in osmium.FileProcessor(sys.argv[1]).with_locations().with_filter(osmium.filter.KeyFilter('railway')):
    if not o.is_way(): continue
    t = dict(o.tags); r, name, who = t.get('railway'), t.get('name', ''), t.get('operator', '')
    if r == 'narrow_gauge' and not re.search('阿里山|祝山', name) or r not in ('rail', 'narrow_gauge') or re.search('糖業|博物館|仕佳', who) or name == '舊山線': continue
    ways['hsr' if '高速鐵路' in who + name or '高鐵' in name else 'rail'].append((name, EXTRA.get(t.get('service', ''), 8), [(n.ref, ((n.location.lon - 119.3) * K * COS, (25.4 - n.location.lat) * K)) for n in o.nodes if n.location.valid()]))

stations = {'rail': [], 'hsr': []}; cut = lambda v: math.floor(v * 100 + .5) / 100
for r in csv.DictReader((Path(sys.argv[2]) / 'gov-facilities.csv').open(encoding='utf-8-sig', newline='')):  # 挑哪些站、站名怎麼寫，跟 make-poi.mjs 一樣
    k = {'火車站': 'rail', '高鐵站': 'hsr'}.get(r['種類']); name = r['名稱'].replace('臺', '台').replace('𦰡', '那')
    if k and r['經度'] and not re.search('興建中|現未停靠|^花蓮港', name): stations[k].append((('高鐵' if k == 'hsr' else '') + name, cut((float(r['經度']) - 119.3) * K * COS), cut((25.4 - float(r['緯度'])) * K)))

far = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])
def dp(p, e):
    keep = {0, len(p) - 1}; todo = [(0, len(p) - 1)]
    while todo:
        i, j = todo.pop(); a, b = p[i], p[j]; L = far(a, b); m, at = 0, 0
        for k in range(i + 1, j):
            d = far(p[k], a) if L < 1e-6 else abs((b[0] - a[0]) * (a[1] - p[k][1]) - (a[0] - p[k][0]) * (b[1] - a[1])) / L
            if d > m: m, at = d, k
        if m > e: keep.add(at); todo += [(i, at), (at, j)]
    return [p[i] for i in sorted(keep)]
long = lambda l: sum(far(a, b) for a, b in zip(l, l[1:]))

for k, ways in ways.items():
    pos, near, called, main = {}, defaultdict(list), {}, set()
    for name, extra, g in ways:
        for (a, p), (b, q) in zip(g, g[1:]):  # 每 20 公尺補一點，車站旁邊的每一條軌道才都找得到
            m = max(1, math.ceil(far(p, q) / .2)); l = [(a, p), *(((a, b, i), (p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m)) for i in range(1, m)), (b, q)]
            if extra == 1: main.update(a for a, _ in l)
            for (a, p), (b, q) in zip(l, l[1:]): pos[a], pos[b] = p, q; near[a].append((b, far(p, q) * extra)); near[b].append((a, far(p, q) * extra)); called[a, b] = called[b, a] = name
    ids = list(pos); tree = cKDTree([pos[i] for i in ids]); every = sorted(stations[k]); st = []
    for s in every:  # 前站、後站、臨時站是同一站，只從一個走
        if all(far(s[1:], o[1:]) > 2 for o in st): st.append(s)
    mine = defaultdict(list); owner = {}
    d, _ = (line := cKDTree([pos[i] for i in main])).query([s[1:] for s in st]); lost = [(s[0], round(v * 100)) for s, v in zip(st, d) if v > 2]; assert not lost, lost  # 車站離正線最遠 200 公尺
    for j, hit in enumerate(tree.query_ball_point([s[1:] for s in st], np.maximum(1.5, d + .3))):
        for i in hit:
            if ids[i] not in owner or far(pos[ids[i]], st[j][1:]) < far(pos[ids[i]], st[owner[ids[i]]][1:]): owner[ids[i]] = j
    for i, j in owner.items(): mine[j].append(i)
    legs = {}; off = lambda i, j: far(pos[i], st[j][1:])
    for j in range(len(st)):  # 從每一條軌道上離車站最近的那一點出發，走到下一站的那一點
        cost = {i: off(i, j) * .01 for i in mine[j] if all(off(b, j) >= off(i, j) for b, _ in near[i])}; back = {}; tick = 0; heap = [(c, tick := tick + 1, i) for i, c in cost.items()]; heapq.heapify(heap); met = set()
        while heap:
            c, _, a = heapq.heappop(heap)
            if c > cost[a] or c > 700: continue
            o = owner.get(a)
            into = o is not None and o != j; on_ = [(b, w) for b, w in near[a] if not into or off(b, o) < off(a, o)]
            if into and not on_:
                if o not in met:
                    met.add(o); path = [a]
                    while path[-1] in back: path.append(back[path[-1]])
                    key = tuple(sorted((j, o)))
                    if key not in legs or c < legs[key][0]: legs[key] = c, path
                continue
            for b, w in on_:
                if c + w < cost.get(b, 1e9): cost[b] = c + w; back[b] = a; heapq.heappush(heap, (c + w, tick := tick + 1, b))
    size = {e: long([pos[i] for i in p]) for e, (c, p) in legs.items()}; link = defaultdict(dict)
    for (a, b), v in size.items(): link[a][b] = link[b][a] = v
    for a, b in list(size):  # 中間那一站旁邊有不停靠的軌道，會多出一條跳過它的
        via = [m for m in link[a] if m in link[b] and link[a][m] + link[m][b] < size[a, b] * 1.2 + 1]
        if via: print('  跳站的不要', st[a][0], st[b][0], '，中間有', st[via[0]][0]); del legs[a, b], link[a][b], link[b][a]
    what = {}
    for e, (c, p) in legs.items():
        n = Counter()
        for a, b in zip(p, p[1:]): n[next((v for w, v in NAME if re.search(w, called[a, b])), '')] += far(pos[a], pos[b])
        what[e] = '高鐵' if k == 'hsr' else max((v, w) for w, v in n.items() if w)[1] if any(n) else ''
    for (a, b), v in list(what.items()):  # 沒寫名稱的那一小段，跟著旁邊那條
        if not v: what[a, b] = Counter(w for e, w in what.items() if w and (a in e or b in e)).most_common(1)[0][0]
    out, on = [], defaultdict(list)
    for name in sorted(set(what.values()), key=lambda n: -sum(size[e] for e in what if what[e] == n)):
        left = {e: legs[e][1] for e in what if what[e] == name}; runs = []; deg = Counter(s for e in left for s in e)
        for s in deg: on[s].append(len(out))
        while left:  # 一段一段接起來，接到分岔或底為止
            s = next((s for s in deg if deg[s] != 2 and any(s in e for e in left)), next(iter(left))[0]); run = []
            while True:
                e = next((e for e in left if s in e), None)
                if not e: break
                p = left.pop(e); q = [pos[i] for i in (p if owner[p[0]] == s else p[::-1])]; run = [*run[:-1], ((run[-1][0] + q[0][0]) / 2, (run[-1][1] + q[0][1]) / 2), *q[1:]] if run else q; s = e[0] if e[1] == s else e[1]
                if deg[s] != 2: break
            run = dp(run, .03)
            while name != '阿里山林鐵' and (back := [i for i in range(1, len(run) - 1) if (run[i][0] - run[i - 1][0]) * (run[i + 1][0] - run[i][0]) + (run[i][1] - run[i - 1][1]) * (run[i + 1][1] - run[i][1]) < 0]): run.pop(back[0])  # 進站多走一點又折回來的；真的會折返的只有阿里山
            runs.append(run)
        at = []
        for r in runs:
            for a, b in zip(r, r[1:]):
                for t in np.arange(.5, max(1, far(a, b)), 1):
                    q = (a[0] + (b[0] - a[0]) * t / max(1, far(a, b)), a[1] + (b[1] - a[1]) * t / max(1, far(a, b)))
                    if all(far(q, v) > 5 for v in at) and all(far(q, v[1:]) > 2 for v in st): at.append(q)
        m = lambda v: int(math.floor(v * 100 + .5)); whole = []
        for r in runs:
            o = [(m(x), m(z)) for x, z in r]; whole.append([v for i, p in enumerate(o) for v in (p if not i else (p[0] - o[i - 1][0], p[1] - o[i - 1][1]))])
        out.append({'n': name, 'd': whole, 'at': [m(v) for q in at for v in q]}); print(k, name, f'{sum(map(long, runs)) / 10:.1f} 公里', len(deg), '站，', len(runs), '條，名牌', len(at), '處', '' if len(runs) == 1 else [f'{long(r) / 10:.1f}' for r in runs])
    stops = []  # 車站的圈畫在線上：來源的點有的在站房、有的在廣場
    for s in every: j = min(range(len(st)), key=lambda j: far(st[j][1:], s[1:])); assert on[j], s; stops.append([s[0], *map(cut, line.data[line.query(s[1:])[1]]), on[j]])
    text = json.dumps({'lines': out, 'stops': stops}, ensure_ascii=False, separators=(',', ':')); (KEPT / f'{k}.json').write_text(text, 'utf8'); print(len(stops), '站', round(len(text) / 1024), 'KB')
