from pathlib import Path
from PIL import Image
import json
root=Path('../work/ripple/readme-v2');media=root/'media'
for p in media.glob('*.png'):
 if p.stem in ['ripple-logo','ripple-mark']:
  im=Image.open(p);im.save(media/(p.stem+'.webp'),lossless=True,method=6)
 elif p.stem in ['cover-wide','cover-compact','lede-wide','lede-compact','toys','worlds','brand-board','ripple-keyart']:
  Image.open(p).convert('RGB').save(media/(p.stem+'.webp'),quality=91,method=6)
for size in [64,128,256,512]:
 im=Image.open(media/'ripple-mark.png');im.thumbnail((size,size),Image.Resampling.LANCZOS);im.save(media/f'ripple-mark-{size}.png',optimize=True)
Image.open(root/'frames/000.png').save(media/'gameplay-still.webp',quality=92,method=6)
print('Prepared alpha-preserving logos, cover exports, icon sizes and motion still.')
