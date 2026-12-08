"""Download pinned CC0 KayKit sources and pack only the hunter's required clips."""
import sys
import json
import pathlib
import struct
import urllib.request

ROOT = pathlib.Path(__file__).parent
REVISION = '672074b73ba276876a19e8816ecdc5241817ab47'
BASE = f'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/{REVISION}/'
PACK = 'addons/kaykit_character_pack_adventures/'


def download(path):
    return urllib.request.urlopen(BASE + path, timeout=60).read()


def compact(doc, binary, destination):
    used_meshes = sorted({n['mesh'] for n in doc['nodes'] if 'mesh' in n})
    for node in doc['nodes']:
        if 'mesh' in node:
            node['mesh'] = used_meshes.index(node['mesh'])
    doc['meshes'] = [doc['meshes'][i] for i in used_meshes]
    used = set()
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            used.update(primitive['attributes'].values())
            if 'indices' in primitive:
                used.add(primitive['indices'])
    for skin in doc.get('skins', []):
        if 'inverseBindMatrices' in skin:
            used.add(skin['inverseBindMatrices'])
    for animation in doc.get('animations', []):
        for sampler in animation['samplers']:
            used.update([sampler['input'], sampler['output']])
    ids = sorted(used)
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            primitive['attributes'] = {k: ids.index(v) for k, v in primitive['attributes'].items()}
            if 'indices' in primitive:
                primitive['indices'] = ids.index(primitive['indices'])
    for skin in doc.get('skins', []):
        if 'inverseBindMatrices' in skin:
            skin['inverseBindMatrices'] = ids.index(skin['inverseBindMatrices'])
    for animation in doc.get('animations', []):
        for sampler in animation['samplers']:
            sampler['input'] = ids.index(sampler['input'])
            sampler['output'] = ids.index(sampler['output'])
    doc['accessors'] = [doc['accessors'][i] for i in ids]
    assert all('sparse' not in a for a in doc['accessors'])
    views = sorted({a['bufferView'] for a in doc['accessors']} | {i['bufferView'] for i in doc.get('images', [])})
    packed = bytearray()
    new_views = []
    for i in views:
        old = doc['bufferViews'][i]
        offset = old.get('byteOffset', 0)
        new_views.append({**old, 'byteOffset': len(packed)})
        packed.extend(binary[offset:offset + old['byteLength']])
        packed.extend(b'\0' * (-len(packed) % 4))
    for value in doc['accessors'] + doc.get('images', []):
        value['bufferView'] = views.index(value['bufferView'])
    doc['bufferViews'] = new_views
    doc['buffers'] = [{'byteLength': len(packed)}]
    data = json.dumps(doc, separators=(',', ':')).encode()
    data += b' ' * (-len(data) % 4)
    glb = struct.pack('<III', 0x46546C67, 2, 28 + len(data) + len(packed))
    glb += struct.pack('<II', len(data), 0x4E4F534A) + data
    glb += struct.pack('<II', len(packed), 0x004E4942) + packed
    (ROOT / destination).write_bytes(glb)
    print(destination, len(glb))


raw = download(PACK + 'Characters/gltf/Rogue.glb')
length = struct.unpack_from('<I', raw, 12)[0]
doc = json.loads(raw[20:20 + length])
binary = raw[28 + length:]
keep = {'Idle', 'Running_A', 'Walking_A', 'Running_Strafe_Left', 'Running_Strafe_Right', 'Walking_Backwards', '1H_Melee_Attack_Chop', 'PickUp'}
doc['animations'] = [a for a in doc['animations'] if a['name'] in keep]
assert {a['name'] for a in doc['animations']} == keep, 'Required authored animation missing'
for node in doc['nodes']:
    if node.get('name') in {'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'}:
        node.pop('mesh', None)
compact(doc, binary, 'hunter.glb')

if '--hunter-only' not in sys.argv:
    folder = PACK + 'Assets/gltf/'
    doc = json.loads(download(folder + 'axe_1handed.gltf'))
    binary = bytearray(download(folder + doc['buffers'][0]['uri']))
    for image in doc.get('images', []):
        data = download(folder + image.pop('uri'))
        binary.extend(b'\0' * (-len(binary) % 4))
        image.update(bufferView=len(doc['bufferViews']), mimeType='image/png')
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data)})
        binary.extend(data)
    compact(doc, binary, 'hunter-axe.glb')
    (ROOT / 'KayKit-LICENSE.txt').write_bytes(download('LICENSE.txt'))
