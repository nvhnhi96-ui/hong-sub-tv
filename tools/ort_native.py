"""Puts the text reader's engine for Windows (onnxruntime-node, MIT) in pc/ort: only the CPU part for this kind of computer.
Usage: python tools/ort_native.py [win32|linux]. The packages come from the npm registry and must match the sums below."""
import sys, io, json, base64, hashlib, tarfile, pathlib, shutil, glob, os, urllib.request
VER = '1.31.1'
SUM = {'onnxruntime-node': 'ijnSghbDHVWaQ2nDPmVccPlCHI8kH1Mx1aJ4a/qzRP16bBcVs4E3EqZQKZCkhWnbqN1tuQWxagimFtDpbPYYQw==',
       'onnxruntime-common': 'F+nnYNiQtmNJ95V6R/isBJqiVpdANCrsMEg1OaF+Bkbl3GAtzWLR7Ng17Ld0QtYtYJyotOHPJzOQn1Y6PLZjpg=='}
plat = sys.argv[1] if len(sys.argv) > 1 else 'win32'
out = pathlib.Path(__file__).resolve().parent.parent / 'pc' / 'ort'
shutil.rmtree(out, ignore_errors=True)
def get(name):
    data = urllib.request.urlopen(f'https://registry.npmjs.org/{name}/-/{name}-{VER}.tgz').read()
    if base64.b64encode(hashlib.sha512(data).digest()).decode() != SUM[name]:
        raise SystemExit('checksum ' + name)
    return tarfile.open(fileobj=io.BytesIO(data), mode='r:gz')
def put(path, data):
    path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(data)
node = out / 'onnxruntime-node'; common = node / 'node_modules' / 'onnxruntime-common'
bins = f'package/bin/napi-v6/{plat}/x64/'
t = get('onnxruntime-node')
for m in t.getmembers():
    n = m.name
    if not m.isfile() or n.endswith('.map'): continue
    # DirectML and dxcompiler (36 MB) are for reading on a graphics card: loaded only when asked for, not needed here
    if (n.startswith(bins) and not n.endswith(('DirectML.dll', 'dxcompiler.dll'))) or (n.startswith('package/dist/') and n.endswith('.js')) or n == 'package/package.json':
        put(node / n[8:], t.extractfile(m).read())
t = get('onnxruntime-common')
for m in t.getmembers():
    if m.isfile() and (m.name == 'package/package.json' or m.name.startswith('package/dist/cjs/')) and not m.name.endswith(('.map', '.d.ts')):
        put(common / m.name[8:], t.extractfile(m).read())
(node / 'LICENSE.txt').write_text('ONNX Runtime ' + VER + ', (c) Microsoft Corporation, MIT License. https://github.com/microsoft/onnxruntime\n', encoding='utf-8')
if plat == 'win32':
    # the C++ runtime beside it (a computer without "Visual C++ Redistributable" could not load the engine)
    need = ['msvcp140.dll', 'msvcp140_1.dll', 'msvcp140_atomic_wait.dll', 'vcruntime140.dll', 'vcruntime140_1.dll']
    dirs = sorted(glob.glob(r'C:\Program Files*\Microsoft Visual Studio\*\*\VC\Redist\MSVC\*\x64\Microsoft.VC14*.CRT'))
    if not dirs: raise SystemExit('no VC runtime on this machine')
    for f in need: shutil.copy(os.path.join(dirs[-1], f), node / bins[8:] / f)
    print('VC runtime from', dirs[-1])
for f in sorted(out.rglob('*')):
    if f.is_file() and f.stat().st_size > 100000: print(f.relative_to(out), f.stat().st_size)
