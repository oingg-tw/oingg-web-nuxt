# 走路幾分鐘：照開放街圖的路，一分鐘走 80 公尺，從每一種設施一路走出去 → data/walk/（不在版控裡）
#   <區>.json       每個社區走到最近的那一個要幾分鐘、是哪一個；外國客去過的景點是 30 分鐘內走得到的每一個
#                   own 是國小 el、國中 jr：每個社區走到自己學區那一所（共同學區有好幾所）各要幾分鐘，走不到、超過 40 分鐘是 null
#   <區>-<圖層>.bin  地圖塗色用：50 公尺一格，一格一個位元組，0 是走不到（超過 30 分鐘），其他是分鐘數加 1
# 用法：python estate/make/make-walk.py <taiwan.osm.pbf> <make-poi.mjs 的原始檔資料夾>（要 osmium、numpy、scipy）。社區、設施、學區（make-schools.mjs）、登記的民宿、景點換了就重跑，大約 8 分鐘
import csv, json, math, re, sys, time
from array import array
from collections import Counter
from pathlib import Path
import numpy as np, osmium
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree
HERE = Path(__file__).parent.parent / 'data'; ROOT = Path(__file__).parents[3]; KEPT = ROOT / 'shared/data/estate'; OUT = HERE / 'walk'; K = 1113.2; COS = math.cos(23.8 * math.pi / 180)  # 跟 make-blocks.mjs 同一個投影，一單位 100 公尺
SPEED, MOST, STEP, CELL = 80, 30, .2, .5  # 一分鐘幾公尺、最多算幾分鐘、路每 20 公尺切一點、一格 50 公尺
FAR = {'indu', 'tomb', 'shrine', 'gas', 'sub', 'tower', 'waste', 'dirt', 'lpg', 'sewage'}  # 嫌惡設施不照路算：味道、噪音不會繞路
read = lambda f: json.loads((KEPT / f).read_text('utf8'))
said = time.time()
def say(*a): print(f'{time.time() - said:5.0f} 秒', *a, flush=True)
minutes = lambda m: np.maximum(1, np.ceil(m * 100 / SPEED - 1e-9))

# ---------- 路 ----------
# 省道的平面道路在台灣標 primary；trunk 是快速公路，標了人行道或可以走的才算
ROAD = set('primary primary_link secondary secondary_link tertiary tertiary_link residential unclassified living_street service road pedestrian footway path steps track cycleway corridor'.split())
def walkable(t):
    foot = t.get('foot')
    if foot in ('no', 'private', 'use_sidepath'): return False
    if foot in ('yes', 'designated', 'permissive'): return t.get('highway') in ROAD | {'trunk', 'trunk_link'}
    if t.get('highway') == 'trunk': return t.get('sidewalk') in ('both', 'left', 'right', 'yes')
    return t.get('highway') in ROAD and t.get('access') not in ('no', 'private') and t.get('motorroad') != 'yes'
def streets(pbf):
    ref, lon, lat, way, gate, track, name, i = array('q'), array('d'), array('d'), array('i'), [], [], [''], 0
    for o in osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY).with_locations():
        if o.is_node():
            if o.tags.get('railway') == 'subway_entrance': gate.append((o.lon, o.lat))
        elif 'highway' in o.tags and walkable(o.tags):
            i += 1; name.append(tidy(o.tags.get('name', '')))
            for n in o.nodes:
                if n.location.valid(): ref.append(n.ref); lon.append(n.location.lon); lat.append(n.location.lat); way.append(i)
        elif o.tags.get('railway') in ('rail', 'narrow_gauge') and o.tags.get('bridge', 'no') == 'no' and o.tags.get('tunnel', 'no') == 'no':  # 高架、地下的走得過去
            l = [(n.location.lon, n.location.lat) for n in o.nodes if n.location.valid()]; track += [(*u, *v) for u, v in zip(l, l[1:])]
    flat = lambda lon, lat: np.column_stack([(np.array(lon) - 119.3) * K * COS, (25.4 - np.array(lat)) * K])
    track = np.array(track); return np.array(ref), flat(lon, lat), np.array(way), flat(*zip(*gate)), np.stack([flat(*track[:, :2].T), flat(*track[:, 2:].T)], 1), name
# 門牌 → 那條路的名字，跟開放街圖的路名比：「板橋區大觀路二段37巷98號」→「大觀路二段37巷」
NUM = dict(zip('1234567890', '一二三四五六七八九十'))
def tidy(s): return re.sub(r'([1-9])段', lambda m: NUM[m[1]] + '段', s.replace('臺', '台').translate(str.maketrans('０１２３４５６７８９', '0123456789')).replace(' ', ''))
def street(a, known=()):
    a = re.sub(r'^.{2}[縣市](新市區|前鎮區|平鎮區|左鎮區|.{1,3}?[鄉鎮市區])', '', tidy(a)); l = [m[1] for s in (a, re.sub(r'^.{1,4}?[村里](\d+鄰)?', '', a)) if (m := re.match(r'([^\d]{1,8}?(?:大道|路|街)(?:[一二三四五六七八九十]+段)?(?:\d+巷)?(?:\d+弄)?)', s))]
    return next((s for s in l if s in known), l[-1] if l else '')  # 有里名的先當路名找，找不到再拿掉：新市一路、三里街不是里
def graph(ref, xy, way):
    # 同一個節點才接得起來（天橋和底下的路不會接在一起）；長的路切成 20 公尺一段，之後找最近的點就等於找最近的路
    _, first, at = np.unique(ref, return_index=True, return_inverse=True); p = xy[first]
    k = way[1:] == way[:-1]; a, b = at[:-1][k], at[1:][k]; a, b = np.minimum(a, b), np.maximum(a, b)
    both, one = np.unique(a.astype(np.int64) * len(p) + b, return_index=True); a, b, way = both // len(p), both % len(p), way[1:][k][one]; k = a != b; a, b, way = a[k], b[k], way[k]
    L = np.hypot(*(p[a] - p[b]).T); n = np.maximum(1, np.ceil(L / STEP)).astype(int); e = np.repeat(np.arange(len(a)), n); j = np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n)
    last = j == n[e] - 1; new = len(p) + np.cumsum(~last) - 1  # 每一段的尾巴：最後一段接回原來的節點，其他是新的點
    tail = np.where(last, b[e], new); head = np.where(j == 0, a[e], np.r_[0, tail[:-1]])
    t = ((j + 1) / n[e])[~last, None]; p = np.vstack([p, p[a[e[~last]]] * (1 - t) + p[b[e[~last]]] * t])
    return p, head, tail, np.maximum(1e-5, (L / n)[e]), way[e]
def spread(net, seeds, limit=np.inf):  # 從一群起點同時走出去：每個點離最近的起點多遠、是哪一個
    far, _, who = dijkstra(net, directed=True, indices=seeds, min_only=True, limit=limit, return_predecessors=True); return far, who
class Tracks:  # 平面的鐵軌：起點接到路上的那一小段不能跨過去，火車站、鐵路邊的房子常常離對面的路比較近
    def __init__(self, l):
        n = np.maximum(1, np.ceil(np.hypot(*(l[:, 1] - l[:, 0]).T) / STEP)).astype(int); e = np.repeat(np.arange(len(l)), n); j = np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n); u, v = l[e, 0], l[e, 1] - l[e, 0]
        self.a, self.b = u + v * (j / n[e])[:, None], u + v * ((j + 1) / n[e])[:, None]; self.tree = cKDTree((self.a + self.b) / 2)
    def across(self, q, t):
        L = np.hypot(*(t - q).T); d, _ = self.tree.query(q, workers=-1); out = np.zeros(len(q), bool); side = lambda u, v, w: (v[..., 0] - u[..., 0]) * (w[..., 1] - u[..., 1]) - (v[..., 1] - u[..., 1]) * (w[..., 0] - u[..., 0])
        for j in np.flatnonzero(d <= L + STEP / 2):
            k = self.tree.query_ball_point((q[j] + t[j]) / 2, L[j] / 2 + STEP / 2); a, b = self.a[k], self.b[k]
            out[j] = (((side(q[j], t[j], a) > 0) != (side(q[j], t[j], b) > 0)) & ((side(a, b, q[j]) > 0) != (side(a, b, t[j]) > 0))).any()
        return out
def self_check():
    l = Tracks(np.array([[[0, 1], [5, 1]]], float)); assert l.across(np.array([[2, 0], [2, 0], [6, 0]], float), np.array([[2, 2], [2, .9], [6, 2]], float)).tolist() == [True, False, False]
    # 兩條平行的路隔著河，只有最右邊有橋：直線 100 公尺，走路要繞 500 公尺過去、再 500 公尺回來
    xy = np.array([[0, 0], [5, 0], [5, 1], [0, 1], [5, 0], [5, 1]], float); p, a, b, w, _ = graph(np.array([1, 2, 3, 4, 2, 3]), xy, np.array([1, 1, 2, 2, 3, 3]))
    net = csr_matrix((np.r_[w, w], (np.r_[a, b], np.r_[b, a])), (len(p),) * 2); assert abs(spread(net, [0])[0][3] - 11) < 1e-6 and len(p) == 4 + 2 * 24 + 4
    for s, t in {'新北市板橋區大觀路二段37巷98號': '大觀路二段37巷', '南雅南路二段122之5號': '南雅南路二段', '臺北市中正區中山南路7、8號;常德街1號': '中山南路', '高雄市苓雅區奏捷里凱旋二路130號': '凱旋二路', '南投縣名間鄉濁水村車站路15號': '車站路', '市民大道4段100號': '市民大道四段', '臺南市新市區新市一路12號': '新市一路', '中庄村中庄56之36號': '', '基隆路一段35巷7弄1之4號': '基隆路一段35巷7弄'}.items(): assert street(s, {'新市一路'}) == t, (s, street(s))
self_check()

pbf, IN = sys.argv[1], Path(sys.argv[2]); ref, xy, way, gates, tracks, called = streets(pbf); tracks = Tracks(tracks); say('路', way[-1], '條，捷運出入口', len(gates))
p, a, b, w, of = graph(ref, xy, way); N = len(p); base = csr_matrix((np.r_[w, w], (np.r_[a, b], np.r_[b, a])), (N, N)); say('點', N)
# 車站的天橋、地下道，開放街圖畫到樓梯底就停了，沒有接到旁邊的馬路（政府資料後台 2026-12-29 找到的；永康那座是站內月台之間的，不能接），接上 60 公尺內、本來要繞 300 公尺以上的那條路
ENDS = {'彰化後站': [(120.53738, 24.08245)], '清水': [(120.56913, 24.26346), (120.56864, 24.26363)], '新竹後站': [(120.97286, 24.80123), (120.97265, 24.80119)]}
around = cKDTree(p); joins = []
for n, l in ENDS.items():
    for lon, lat in l:
        e = np.array([(lon - 119.3) * K * COS, (25.4 - lat) * K]); d, i = around.query(e); assert d < .1, (n, d); far = dijkstra(base, indices=i, limit=3)
        k = np.array(around.query_ball_point(e, .6)); k = k[np.isinf(far[k])]; k = k[~tracks.across(np.tile(e, (len(k), 1)), p[k])] if len(k) else k
        if len(k): j = k[np.argmin(np.hypot(*(p[k] - e).T))]; joins.append((i, j, max(1e-5, np.hypot(*(p[j] - e))))); say(n, '接上', round(joins[-1][2] * 100), '公尺外的路')
        else: say(n, '有一端沒有接：60 公尺內的路都已經接好，或在平面鐵軌對面')
if joins: u, v, s = map(np.array, zip(*joins)); a, b, w, of = np.r_[a, u], np.r_[b, v], np.r_[w, s], np.r_[of, np.zeros(len(u), int)]; base = csr_matrix((np.r_[w, w], (np.r_[a, b], np.r_[b, a])), (N, N))
# 沒有接到外面的一小段路（圍牆裡的、還沒畫完的）不能當起點。離島的路網本來就小，留 5 公里以上的
_, part = connected_components(base, directed=False); size = np.bincount(part); good = np.flatnonzero(size[part] >= 250); tree = cKDTree(p[good]); say('路網', (size >= 250).sum(), '塊，最大', sorted(size)[-12:], '丟掉的點', N - len(good))
def snap(q, most=np.inf): d, i = tree.query(q, distance_upper_bound=most, workers=-1); return d, np.where(np.isfinite(d), good[np.minimum(i, len(good) - 1)], -1)
# 有門牌的，走到門牌寫的那條路（150 公尺內找得到同名的路），不是最近的那一條：最近的常常是後面的巷子，大門不在那裡
ok = np.isin(a, good); num = {n: i for i, n in enumerate(sorted(set(called)))}; tag = np.array([num[n] for n in called])[of]; order = np.argsort(tag, kind='stable'); order = order[ok[order]]; cut = np.searchsorted(tag[order], np.arange(len(num) + 1))
def door(q, names):
    d, i = snap(q); group = {}
    for j, n in enumerate(names):
        if n: group.setdefault(n, []).append(j)
    found = np.zeros(len(q), bool)
    for n, js in group.items():
        if n not in num: continue
        e = order[cut[num[n]]:cut[num[n] + 1]]
        if not len(e): continue
        on = np.unique(np.r_[a[e], b[e]]); f, k = cKDTree(p[on]).query(q[js], distance_upper_bound=1.5)
        for j, f, k in zip(js, f, k):
            if np.isfinite(f): d[j], i[j], found[j] = f, on[k], True
    moved = 0
    for j in np.flatnonzero(~found & tracks.across(q, p[i])):  # 對得到路名的照路名：車站的坐標常常落在月台上，地址寫的才是大門
        k = np.array(tree.query_ball_point(q[j], 1.5), int); f = np.hypot(*(tree.data[k] - q[j]).T); k, f = k[np.argsort(f)], np.sort(f); same = np.flatnonzero(~tracks.across(np.tile(q[j], (len(k), 1)), tree.data[k]))
        if len(same): d[j], i[j] = f[same[0]], good[k[same[0]]]; moved += 1
    say('隔著鐵軌、換到同一邊的路', moved, '個'); return d, i, found

# ---------- 起點 ----------
towns = read('towns.json')['towns']; files = sorted(f for f in (HERE / 'blocks').glob('*-*.json')); blocks = {f.stem: json.loads(f.read_text('utf8')) for f in files}; assert len(blocks) == len(towns)
start = {}  # 圖層 → [(名稱, x, z)]
for d in blocks.values():
    for k, l in d['poi'].items():
        if k not in FAR: start.setdefault(k, {}).update({(n, x, z): 1 for n, x, z, *_ in l})
start = {k: list(v) for k, v in start.items()}
# 捷運走到出入口：每個出入口算給最近的那一站（400 公尺內），沒有畫出入口的站量到站的位置
XY = lambda r: ((float(r['經度']) - 119.3) * K * COS, (25.4 - float(r['緯度'])) * K); half = lambda v: math.floor(v * 100 + .5) / 100
sheets = {f: [r for r in csv.DictReader((IN / f).open(encoding='utf-8-sig', newline='')) if r['經度']] for f in ('gov-facilities.csv', 'gov-care.csv')}
gates = np.vstack([gates, [XY(r) for r in sheets['gov-facilities.csv'] if r['種類'] == '捷運出入口']])
st = start['mrt']; d, i = cKDTree([s[1:] for s in st]).query(gates); exits = [(st[i][0], *g) for g, d, i in zip(gates.tolist(), d, i) if d <= 4]; has = {n for n, *_ in exits}
start['mrt'] = exits + [s for s in st if s[0] not in has]; say('捷運站', len({s[0] for s in st}), '個，有出入口的', len(has))
# 火車站、高鐵站也走到出入口。同一站有幾個出入口寫同一個地址的（台南站的後站也寫前站的地址），那個地址不能用，走到旁邊的路
doors = {}
for r in csv.DictReader((IN / 'gov-station-exits.csv').open(encoding='utf-8-sig', newline='')): doors.setdefault(('rail' if r['layer'] == 'railway_exit' else 'hsr', r['station_name']), []).append(r)
rail = {(k, x, z): n for k in ('rail', 'hsr') for n, x, z in start[k]}; start['rail'], start['hsr'] = [], []; front = {}; have = 0
for r in sheets['gov-facilities.csv']:
    k = {'火車站': 'rail', '高鐵站': 'hsr'}.get(r['種類']); n = k and rail.pop((k, *map(half, XY(r))), None)
    if not n: continue
    l = doors.get((k, r['名稱']), []); have += len(l) > 0; same = Counter(e['address'] for e in l)
    if not l: start[k].append((n, *map(half, XY(r))))
    for e in l:
        at = XY({'經度': e['longitude'], '緯度': e['latitude']}); start[k].append((n, *at))
        front[tuple(map(half, at))] = e['address'] if same[e['address']] == 1 else ''
assert not rail, rail; say('火車站', len({s[0] for s in start['rail']}), '個，高鐵站', len({s[0] for s in start['hsr']}), '個，有出入口的', have)
# 學區的學校多半就是地圖上的「小」「中」；高中的國中部、分校另外加
zones = {f.stem: json.loads(f.read_text('utf8')) for f in (HERE / 'schools').glob('*.json')}; assert zones, '沒有 data/schools/，先跑 make-schools.mjs'
drawn = {(x, z): (k, i) for k in ('hi', 'jr', 'el') for i, (_, x, z) in enumerate(start[k])}
start['own'] = list(dict.fromkeys(tuple(s) for d in zones.values() for o in d.values() for s in o['s'] if tuple(s[1:]) not in drawn)); drawn |= {(x, z): ('own', i) for i, (_, x, z) in enumerate(start['own'])}
if not start['own']: del start['own']
# 登記的民宿：dots.json 是選區地圖上的位置，離島移過，搬回來
moved = {m[0]: [float(v) for v in m[1].split(',')] for m in re.findall(r'(\S+): \[([\d., -]+)\]', re.search(r'const MOVED[^=]*= \{([^}]*)\}', (ROOT / 'app/utils/estate/ways.ts').read_text('utf8'))[1])}; assert len(moved) == 5
start['inn'] = []
dots = read('dots.json')
for t, l in zip(towns, dots):
    f, x, y, u, v = moved.get(t['t']) or moved.get(t['c']) or [1, 0, 0, 0, 0]; start['inn'] += [('', (a - u) / f + x, (b - v) / f + y) for a, b in zip(l[::2], l[1::2])]

# 外國客去過的景點：範圍的邊每 20 公尺一個起點，範圍裡面的路都算到了；沒有範圍的只有中心點。整片山林的不量
def inside(q, rings):
    c = np.zeros(len(q), bool)
    for r in rings:
        o = np.zeros(len(q), bool)
        for (x1, y1), (x2, y2) in zip(r, np.roll(r, -1, 0)):
            if y1 != y2: o ^= ((y1 > q[:, 1]) != (y2 > q[:, 1])) & (q[:, 0] < (x2 - x1) * (q[:, 1] - y1) / (y2 - y1) + x1)
        c |= o
    return c
seen = []
for o in read('visitors.json')['list']:
    if 'x' not in o or o.get('wide') or max(math.floor(v + .5) for v in o['p']) < 1: continue
    rings = [np.array(l).reshape(-1, 2) for l in o.get('g', [])]; o['rings'] = rings if o.get('k') == 'area' else []; edge = [[o['x'], o['z']]]
    if rings: edge = np.vstack([np.vstack([q + (r - q) * t for t in np.arange(0, 1, min(1, .2 / max(1e-9, np.hypot(*(r - q)))))]) for l in rings for q, r in zip(l[:-1], l[1:])] + [l[-1:] for l in rings])
    o['edge'] = np.array(edge, float); seen.append(o)

# 每個起點是另外加的一個點，只能走出去、走不回來：從設施到旁邊的路，再沿著路走
from_ = {k: np.array([s[1:] for s in v], float) for k, v in start.items()}; from_ |= {f'seen{i}': o['edge'] for i, o in enumerate(seen)}
# 學校、醫院這些的地址寫的是大門那條路。make-poi.mjs 只留名稱和位置，拿位置對回去
road = {tuple(map(half, XY(r))): street(r['地址'], num) for l in sheets.values() for r in l if r['種類'] != '捷運出入口'} | {k: street(v, num) for k, v in front.items()}
q = np.vstack(list(from_.values())); names = [road.get(tuple(map(half, s)), '') if k in ('hosp', 'el', 'jr', 'hi', 'care', 'nurse', 'rail', 'hsr') else '' for k, v in from_.items() for s in v]; d, i, found = door(q, names); where = {}; at = N
say('設施有路名的', sum(map(bool, names)), '，走到那條路的', found.sum())
# 不知道門口在哪條路的，旁邊 40 公尺內的路都算到得了：最近的常常是一座天橋，馬路其實就在旁邊
free = np.flatnonzero(~found & np.concatenate([np.full(len(v), not k.startswith('seen')) for k, v in from_.items()])); ring = tree.query_ball_point(q[free], .4, workers=-1)
more = good[np.concatenate(ring).astype(int)]; whose = np.repeat(free, [len(l) for l in ring]); more_d = np.hypot(*(p[more] - q[whose]).T); same = ~tracks.across(q[whose], p[more]); more, whose, more_d = more[same], whose[same], more_d[same]
for k, v in from_.items():
    ids = np.arange(at, at + len(v)); off = d[at - N:at - N + len(v)]
    if k.startswith('seen') and len(v) > 1 and (off <= 1).any(): ids = ids[off <= 1]  # 範圍的邊有一段在山裡、水上，走不到那裡
    where[k] = ids; at += len(v)
    if not k.startswith('seen'): say(k, len(v), '個，離最近的路（公尺）中位', round(np.median(off) * 100), '第 99 百分位', round(np.percentile(off, 99) * 100), '最遠', round(off.max() * 100))
out = np.arange(N, at); k = more != i[whose]; net = csr_matrix((np.r_[w, w, np.maximum(d, 1e-5), more_d[k] + 1e-5], (np.r_[a, b, out, whose[k] + N], np.r_[b, a, i, more[k]])), (at, at))

# ---------- 走 ----------
people = np.vstack([[[g['x'], g['z']] for g in d['list']] for d in blocks.values() if d['list']]); pd, pi, found = door(people, [street(g['a'], num) for d in blocks.values() for g in d['list']]); say('社區', len(people), '走到門牌那條路的', found.sum(), '離最近的路（公尺）中位', round(np.median(pd) * 100), '第 99 百分位', round(np.percentile(pd, 99) * 100), '超過 200 公尺的', (pd > 2).sum())
walks = {}
for k in start:
    far, who = spread(net, where[k]); m = far[pi] + pd; walks[k] = far[:N].astype(np.float32), m, who[pi] - where[k][0]
    ok = np.isfinite(m); line = np.hypot(*(from_[k][walks[k][2][ok]] - people[ok]).T); assert (m[ok] >= line - 1e-6).all(), k  # 走路不會比直線短
    near = ok & (m <= 24); r = m[near] / np.maximum(.01, np.hypot(*(from_[k][walks[k][2][near]] - people[near]).T)); say(k, '走得到的社區', ok.sum(), '30 分鐘內', near.sum(), '是直線的幾倍：中位', round(np.median(r), 2), '九成在', round(np.percentile(r, 90), 2), '以內')
trips = []
for i, o in enumerate(seen):
    far, _ = spread(net, where[f'seen{i}'], MOST * SPEED / 100); on = np.flatnonzero(np.isfinite(far[:N])); far = far[on]
    if o['rings']: far[inside(p[on], o['rings'])] = 0
    trips.append((on, far.astype(np.float32)))
say('景點', len(seen))

# 走到自己學區的那一所：一所學校只看附近那一塊路網，直線超過 40 分鐘的走路也到不了
LIMIT = 40 * SPEED / 100; order_x = np.argsort(np.r_[p[:, 0], q[:, 0]], kind='stable'); every = np.vstack([p, q]); xs = every[order_x, 0]; homes_at = {}; at = 0
for name, d in blocks.items(): homes_at[name] = slice(at, at + len(d['list'])); at += len(d['list'])
wanted = {}  # 學校 → [(哪一區, el 或 jr, 第幾所)]
for name, d in zones.items():
    for k, o in d.items():
        for j, s in enumerate(o['s']): wanted.setdefault(tuple(s[1:]), []).append((name, k, j))
own = {}
for (x, z), l in wanted.items():
    k, i = drawn[(x, z)]; node = int(where[k][i]); s = every[node]
    ids = order_x[np.searchsorted(xs, s[0] - LIMIT):np.searchsorted(xs, s[0] + LIMIT)]; ids = np.append(ids[(np.abs(every[ids, 1] - s[1]) <= LIMIT) & (ids < N)], node)
    far = dijkstra(net[ids][:, ids], indices=len(ids) - 1, limit=LIMIT); reached = np.full(N, np.inf, np.float32); reached[ids[:-1]] = far[:-1]
    for name, k, j in l:
        me = homes_at[name]; m = reached[pi[me]] + pd[me]; own[name, k, j] = [int(minutes(v)) if v <= LIMIT else None for v in m]
own = {name: {k: [[own[name, k, j][i] for j in o['of'][g]] if g >= 0 else None for i, g in enumerate(o['m'])] for k, o in d.items()} for name, d in zones.items()}
known = [v for d in own.values() for l in d.values() for s in l if s for v in s]; say('學區的學校', len(wanted), '所，社區走得到的', sum(v is not None for v in known), '／', len(known))

# ---------- 寫檔 ----------
OUT.mkdir(exist_ok=True)
for f in OUT.iterdir(): f.unlink()
def grid(name, v, x0, y0, wide):  # 只留有顏色的那一塊
    v = v.reshape(-1, wide); r, c = np.flatnonzero(v.any(1)), np.flatnonzero(v.any(0))
    if not len(r): return None
    v = v[r[0]:r[-1] + 1, c[0]:c[-1] + 1]; (OUT / f'{name}.bin').write_bytes(v.tobytes()); return [int(x0 + c[0]), int(y0 + r[0]), *v.shape[::-1]]
def shade(m): return np.where(m <= MOST, m + 1, 0).astype(np.uint8)
at = 0; scratch = np.full(N, np.inf, np.float32)
for name, d in blocks.items():
    n = len(d['list']); me = slice(at, at + n); at += n; x1, y1, x2, y2 = d['box']; x0, y0 = math.floor(x1 / CELL), math.floor(y1 / CELL); wide, tall = math.ceil(x2 / CELL) - x0, math.ceil(y2 / CELL) - y0
    cells = np.column_stack([np.tile((np.arange(wide) + x0 + .5) * CELL, tall), np.repeat((np.arange(tall) + y0 + .5) * CELL, wide)]); cd, ci = snap(cells, 1.5); on = ci >= 0; out = {}
    for k in [*(k for k in d['poi'] if k not in FAR), *(['inn'] if dots[d['i']] else [])]:
        far, m, who = walks[k]; v = np.full(len(cells), np.inf); v[on] = minutes(far[ci[on]] + cd[on]); names = {}; o = out[k] = {}
        o['m'] = [None if not np.isfinite(x) else int(minutes(x)) for x in m[me]]; o['i'] = [names.setdefault(start[k][w][0], len(names)) if x else 0 for w, x in zip(who[me], o['m'])]; o['n'] = list(names)
        box = grid(f'{name}-{k}', shade(v), x0, y0, wide)
        if box: o['box'] = box
    l = []
    for i, o in enumerate(seen):
        e = o['edge']; r = MOST * SPEED / 100
        if e[:, 0].max() < x1 - r or e[:, 0].min() > x2 + r or e[:, 1].max() < y1 - r or e[:, 1].min() > y2 + r: continue
        nodes, far = trips[i]; scratch[nodes] = far; v = np.full(len(cells), np.inf); v[on] = minutes(scratch[ci[on]] + cd[on]); m = minutes(scratch[pi[me]] + pd[me]); scratch[nodes] = np.inf
        if o['rings']: v[inside(cells, o['rings'])] = 0; m[inside(people[me], o['rings'])] = 0
        box = grid(f'{name}-seen{len(l)}', shade(v), x0, y0, wide)
        if box: l.append({'n': o['n'], 'box': box, 'm': {str(j): int(x) for j, x in enumerate(m) if x <= MOST}})
    if l: out['seen'] = l
    if name in own: out['own'] = own[name]
    (OUT / f'{name}.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), 'utf8')
size = lambda g: round(sum(f.stat().st_size for f in OUT.glob(g)) / 1e6, 1); say('json', size('*.json'), 'MB，bin', size('*.bin'), 'MB，', len(list(OUT.iterdir())), '個檔')
