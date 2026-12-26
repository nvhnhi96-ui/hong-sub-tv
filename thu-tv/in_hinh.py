#!/usr/bin/env python3
"""Small copies of the pictures, written into the log of the run (base64), to be looked at without downloading the artifact."""
import base64, glob, io, os, sys
from PIL import Image
for f in sorted(glob.glob(sys.argv[1] + '/*.png')):
    try: im = Image.open(f).convert('RGB')
    except Exception as e: print('HINH_LOI', os.path.basename(f), e); continue
    n = os.path.basename(f)[:-4]; b = io.BytesIO(); im.resize((1280, 720), Image.LANCZOS).save(b, 'JPEG', quality=80); t = base64.b64encode(b.getvalue()).decode()
    print('HINH_DAU', n)
    for i in range(0, len(t), 4000): print('HINH_B', t[i:i + 4000])
    print('HINH_CUOI', n)
