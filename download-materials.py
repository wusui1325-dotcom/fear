from pathlib import Path
import requests, hashlib, json, time
root = Path(__file__).parent / 'public/materials'
root.mkdir(parents=True, exist_ok=True)
assets = ['blue_floor_tiles_01', 'blue_plaster_wall']
records = []
session = requests.Session()
for asset in assets:
    r = session.get(f'https://api.polyhaven.com/files/{asset}', timeout=45)
    r.raise_for_status()
    files = r.json()
    for channel in ['Diffuse', 'nor_gl', 'Rough']:
        spec = files[channel]['1k']['jpg']
        dest = root / f'{asset}_{channel}.jpg'
        for attempt in range(3):
            try:
                res = session.get(spec['url'], timeout=90)
                res.raise_for_status()
                data = res.content
                if hashlib.md5(data).hexdigest() != spec['md5']:
                    raise ValueError('Asset checksum mismatch')
                dest.write_bytes(data)
                break
            except Exception:
                if attempt == 2: raise
                time.sleep(2)
        records.append(dict(asset=asset, channel=channel, path=dest.name, source=spec['url'],
                            license='CC0-1.0', sha256=hashlib.sha256(data).hexdigest(), bytes=len(data)))
        print(dest.name, len(data), flush=True)
(root / 'manifest.json').write_text(json.dumps(records, indent=2))