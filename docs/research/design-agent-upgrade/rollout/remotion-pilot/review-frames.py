#!/usr/bin/env python3
"""Private review frames decoded from the actual MP4; requires existing Pillow."""
import json
import os
from pathlib import Path
import subprocess
import sys
from PIL import Image, ImageDraw

out = Path(sys.argv[1]).resolve(strict=True)
ffmpeg = Path(sys.argv[2]).resolve(strict=True)
frames = [0, 12, 44, 45, 57, 89, 90, 102, 134, 135, 147, 179]
video = out / 'evaluation.mp4'
if not video.is_file() or not str(out).startswith(str(Path.home() / '.hermes/cache/scratch') + '/'):
    raise SystemExit('canonical private evidence and real MP4 required')
env = {k: v for k, v in os.environ.items() if not k.startswith('GIT_') and k not in ('PYTHONPATH', 'NODE_PATH', 'NODEPATH')}
if sys.platform == 'darwin':
    env['DYLD_LIBRARY_PATH'] = str(ffmpeg.parent)
selection = '+'.join(f'eq(n,{f})' for f in frames)
command = [str(ffmpeg), '-v', 'error', '-xerror', '-i', str(video), '-vf', f"select='{selection}'", '-fps_mode', 'vfr', '-start_number', '0', '-n', str(out / 'decoded-%02d.png')]
p = subprocess.run(command, env=env, capture_output=True, text=True)
(out / 'decoded-frames.log').write_text(p.stdout + p.stderr)
if p.returncode:
    raise SystemExit(p.returncode)
sheet = Image.new('RGB', (1280, 4 * 280), '#e7e7e1')
draw = ImageDraw.Draw(sheet)
for i, frame in enumerate(frames):
    image = Image.open(out / f'decoded-{i:02d}.png').convert('RGB')
    if image.size != (1280, 720):
        raise ValueError('decoded frame dimensions mismatch')
    image.thumbnail((426, 240))
    x, y = (i % 3) * 426, (i // 3) * 280
    draw.text((x + 10, y + 6), f'MP4 frame {frame} / {frame / 30:.3f}s', fill='#202420')
    sheet.paste(image, (x, y + 26))
sheet.save(out / 'decoded-contact-sheet.png')
(out / 'decoded-frame-map.json').write_text(json.dumps({'command': command, 'frames': {f'decoded-{i:02d}.png': frame for i, frame in enumerate(frames)}}, indent=2) + '\n')
print(out / 'decoded-contact-sheet.png')
