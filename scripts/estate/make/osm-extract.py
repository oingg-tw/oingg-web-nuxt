# 開放街圖全台檔 → 一行一條線的 ways.ndjson（路、鐵路、水、公園、鄉鎮市區界線、設施點）。座標已投影成 100 公尺一單位
import osmium, json, math, sys
K = 1113.2; C = math.cos(23.8 * math.pi / 180)
xy = lambda n: (round((n.lon - 119.3) * K * C, 2), round((25.4 - n.lat) * K, 2))
ROAD = dict(motorway=2, trunk=2, primary=2, secondary=1, tertiary=1, residential=0, unclassified=0, living_street=0)
out = open(sys.argv[2], 'w', encoding='utf8'); n = {}
def put(kind, name, rings, **more):
    n[kind] = n.get(kind, 0) + 1; out.write(json.dumps([kind, name, rings, more] if more else [kind, name, rings], ensure_ascii=False, separators=(',', ':')) + '\n')
class H(osmium.SimpleHandler):
    def way(self, w):
        t = w.tags; h = t.get('highway'); r = t.get('railway')
        if h in ROAD: kind = 'r%d' % ROAD[h]
        elif r in ('rail', 'subway', 'light_rail') and t.get('tunnel') != 'yes' and 'service' not in t: kind = 'rail'
        else: return
        g = [xy(x) for x in w.nodes if x.location.valid()]
        if len(g) > 1: put(kind, t.get('name', '') if h else '', [g])
    def area(self, a):
        t = a.tags
        if t.get('boundary') == 'administrative' and t.get('admin_level') in ('4', '6', '7', '8', '9'): kind = 'b' + t.get('admin_level')
        elif t.get('natural') == 'water' or t.get('waterway') == 'riverbank': kind = 'water'
        elif t.get('leisure') == 'park': kind = 'park'
        else: return
        rings = []
        for o in a.outer_rings():
            rings.append([xy(x) for x in o])
            for i in a.inner_rings(o): rings.append([xy(x) for x in i])
        if rings: put(kind, t.get('name', ''), rings, **({'en': t.get('name:en', '')} if kind[0] == 'b' else {}))
H().apply_file(sys.argv[1], locations=True, idx='flex_mem')
out.close(); print(n)
