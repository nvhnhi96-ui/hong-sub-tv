#!/bin/bash
# The readers to compare, into <workdir>/m/<name>/ (det.onnx, rec.onnx, keys.txt) and onnxruntime-web into <workdir>/ortd.
#   v3:     the one in the app now (PP-OCRv3, web/ocr = pc/app/ocr)
#   v6tiny: PP-OCRv6 tiny;  v6sq: PP-OCRv6 small, its recognition weights stored as 8-bit (smaller, a little faster)
# The PP-OCRv6 files are PaddleOCR's ONNX exports (Apache-2.0) as packed on npm by @arcships (checked by their SHA256SUMS).
set -euo pipefail
REPO=$1; W=$2
mkdir -p "$W/m/v3" "$W/m/v6tiny" "$W/m/v6sq" "$W/npm"
cp "$REPO"/web/ocr/{det.onnx,rec.onnx,keys.txt} "$W/m/v3/"
cd "$W/npm"
pk(){ mkdir -p "$1"; (cd "$1" && npm pack "$2" --silent >/dev/null && tar xzf ./*.tgz); }
pk ort onnxruntime-web@1.31.1
pk tiny @arcships/light-ocr-model-ppocrv6-tiny@0.1.0
pk small @arcships/light-ocr-model-ppocrv6-small@0.3.4
(cd tiny/package/bundle && sha256sum -c SHA256SUMS --quiet)
(cd small/package/bundle && sha256sum -c SHA256SUMS --quiet --ignore-missing)
ln -sfn "$W/npm/ort/package/dist" "$W/ortd"
T=tiny/package/bundle; S=small/package/bundle
cp $T/det/inference.onnx "$W/m/v6tiny/det.onnx"; cp $T/rec/inference.onnx "$W/m/v6tiny/rec.onnx"
cp $S/det/inference.onnx "$W/m/v6sq/det.onnx"
python3 - "$T/rec/dictionary.json" "$W/m/v6tiny/keys.txt" "$S/rec/dictionary.json" "$W/m/v6sq/keys.txt" "$S/rec/inference.onnx" "$W/m/v6sq/rec.onnx" <<'P'
import json, sys
a = sys.argv[1:]
for src, dst in ((a[0], a[1]), (a[2], a[3])):
    open(dst, 'w', encoding='utf-8').write('\n'.join(json.load(open(src))['characters']) + '\n')
from onnxruntime.quantization import quantize_dynamic, QuantType
quantize_dynamic(a[4], a[5], weight_type=QuantType.QInt8, op_types_to_quantize=['MatMul', 'Gemm'])
P
ls -la "$W"/m/*
