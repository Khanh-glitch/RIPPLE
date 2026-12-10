from pathlib import Path
from PIL import Image,ImageOps,ImageDraw
import json
root=Path('../work/ripple/readme-v2'); media=root/'media'
for name,still in [('fish',12),('frog',8),('chain',9),('gather',29)]:
    frames=[Image.open(p).convert('RGB') for p in sorted((root/'scenes'/name).glob('*.png'))]
    assert len(frames)==48,(name,len(frames))
    frames[0].save(media/(name+'.webp'),save_all=True,append_images=frames[1:],duration=[67]*47+[500],loop=0,quality=90,method=5)
    frames[still].save(media/(name+'-still.webp'),lossless=True,method=6)
    print(name,(media/(name+'.webp')).stat().st_size)
for name in ['mode-stillwater','mode-lab']:
    Image.open(media/(name+'.png')).convert('RGB').save(media/(name+'.webp'),lossless=True,method=6)
for p in media.glob('heading-*.png'):
    Image.open(p).save(p.with_suffix('.webp'),lossless=True,method=6)
sheet=Image.new('RGB',(900,4*330),'#fff8e5');d=ImageDraw.Draw(sheet)
for i,name in enumerate(['fish','frog','chain','gather']):
    for j,n in enumerate([0,9,29]):
        im=Image.open(root/'scenes'/name/(str(n).zfill(3)+'.png'));im.thumbnail((300,300));sheet.paste(im,(j*300,i*330+25))
    d.text((8,i*330+5),name,fill='#073642')
sheet.save(root/'scene-contact.png')
