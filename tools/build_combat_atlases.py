"""Pack original combat frames without changing sources. Requires Pillow.
Run from repository root: python tools/build_combat_atlases.py
Crops transparent margins and scales to the game's on-screen resolution.
Metadata preserves a common body root, ground level, and airborne poses.
"""
from pathlib import Path
from PIL import Image
from build_delivery_assets import OUT as DELIVERY_OUT, save_exact, write_json, rgba

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/combat'
COMMON = {
 'idle': 'ilde_fight', 'walk': 'combat_move/combat_move',
 'retreat': 'combat_move/combat_move_backward', 'block': 'block',
 'dodge': 'dash', 'hit': 'get_hit', 'ko': 'defeat',
}
PLAYER_MOVEMENT = {**COMMON, 'dodge': 'dash/combat_back_dash'}
PLAYER_FORWARD_DODGE = {'dodge-forward': 'dash/combat_forward_dash'}
MOVES = {
 'jab':'Boxing/jab', 'hook':'Boxing/hook', 'uppercut':'Boxing/uppercut',
 'mma-jab':'MMA/jab', 'cross':'MMA/cross', 'low-kick':'MMA/low_kick',
 'axe-kick':'Taekwondo/axe_kick', 'front-kick':'Taekwondo/front_kick',
 'spinning-back-kick':'Taekwondo/spinning_back_kick', 'teep':'Muay Thai/teep',
 'roundhouse':'Muay Thai/roudhouse_kick',
 'jumping-roundhouse':'Muay Thai/jumping_roundhouse_kick',
}
ENEMIES = {
 'kim': ('kim dong won', {'idle':'idle','walk':'move/move','retreat':'move/retreat','block':'block','hit':'get_hit','ko':'defeat','attack0':'jab','attack1':'cross','attack2':'low_kick'}),
 'kwon': ('kwon tae-young', {'idle':'idle','walk':'move/move_forward','retreat':'move/move_backward','block':'block','dodge':'dash','hit':'get_hit','ko':'defeat','attack0':'gyaku tsuki','attack1':'mae_geri','attack2':'yoko_geri'}),
 'yeo': ('yeo eun-sol', {'idle':'idle','walk':'move/move_forward','retreat':'move/move_backward','block':'block','dodge':'dash','hit':'get_hit','ko':'defeat','attack0':'jab','attack1':'cross','attack2':'low_kick'}),
 'shim': ('shim ha-min', {'idle':'idle','walk':'move/move_forward','retreat':'move/move_backward','block':'block','dodge':'dash','hit':'get_hit','ko':'defeat','attack0':'jab','attack1':'cross','attack2':'low_kick'}),
 'bang': ('bang jung-eum', {'idle':'idle','walk':'move/move_forward','retreat':'move/move_backward','block':'block','dodge':'dash','hit':'get_hit','ko':'defeat','attack0':'teep','attack1':'roundhouse_kick','attack2':'jumping_roundhouse'}),
 'jang': ('chun-soo jang', {'idle':'idle','walk':'move/move_forward','retreat':'move/move_backward','block':'block','dodge':'dash','hit':'get_hit','ko':'defeat','attack0':'front_kick','attack1':'axe_kick','attack2':'spinning_back_kick'}),
 'cha': ('cha so-wol', {'idle':'idle','walk':'move/move_forward','retreat':'move/move_backward','block':'block','dodge':'dash','hit':'get_hit','ko':'defeat','attack0':'teep','attack1':'roundhouse_kick','attack2':'jumping_roundhouse'}),
 'young': ('young woong', {'idle':'idle','walk':'move/move_forward','retreat':'move/move_backward','block':'block','dodge':'dash','hit':'get_hit','ko':'defeat','attack0':'jab','attack1':'hook','attack2':'uppercut'}),
 'sunny': ('sunny jaa', {'idle':'idle','walk':'move/move_forward','retreat':'move/move_backward','block':'block','dodge':'dash','hit':'get_hit','ko':'defeat','attack0':'jab','attack1':'teep','attack2':'low_kick'}),
 'lee': ('ja-kyung lee', {'idle':'idle','walk':'move/move_forward','retreat':'move/move_backward','block':'block','dodge':'dash','hit':'get_hit','ko':'defeat','attack0':'jab','attack1':'hook','attack2':'low_kick'}),
 'yang': ('ki-hoon yang', {'idle':'idle','walk':'move/move_forward','retreat':'move/move_backward','block':'block','dodge':'dash','hit':'get_hit','ko':'defeat','attack0':'jab','attack1':'cross','attack2':'low_kick'}),
 'maria': ('maria', {'idle':'idle','walk':'move/move_forward','retreat':'move/move_backward','block':'block','dodge':'dash','hit':'get_hit','ko':'defeat','attack0':'jab','attack1':'low_kick','attack2':'jumping_roundhouse_kick'}),
}
BODY_OFFSETS = {'player':41.5, 'kim':20.5, 'kwon':.5, 'yeo':4.5,
 'shim':8.5, 'bang':3.5, 'jang':8.5, 'cha':5.5, 'young':17,
 'sunny':1.5, 'lee':-8.5, 'yang':11.5, 'maria':7.5}
SCALE = 0.56
SIZE = 2048


def pose(image, skin, action, direction):
    """Measure the opaque sole instead of treating stray alpha as the floor."""
    mask = image.getchannel('A').point(lambda a: 255 if a >= 100 else 0)
    _, _, _, bottom = mask.getbbox()
    feet = mask.crop((0, bottom - 12, image.width, bottom)).getbbox()
    anchor = image.width / 2 - BODY_OFFSETS.get(skin, BODY_OFFSETS['player']) * direction
    if action in ('idle', 'block'):
        anchor = (feet[0] + feet[2]) / 2
        # A detached vertical mark occurs beside two classic/holiday idle frames.
        if action == 'idle' and skin in ('player', 'skin-new-year'):
            edge = round(anchor + 145 * direction)
            bounds = (edge, 0, image.width, image.height) if direction == 1 else (0, 0, edge, image.height)
            image.paste((0, 0, 0, 0), bounds)

    # Jumps and dashes use the common canvas baseline. For a grounded pose
    # the foot (or the fallen body) must touch the mat even on a shifted cel.
    aerial = action in ('dodge', 'dodge-forward', 'jumping-roundhouse') or (
        action == 'attack2' and skin in ('bang', 'cha', 'maria'))
    floor = 601 if aerial and bottom < 596 else bottom
    # Some exported cels have almost invisible residue 23 px below the sole.
    # Leave two source pixels of soft contour, never anchor to that residue.
    left, top, right, edge = image.getbbox()
    box = (left, top, right, min(edge, bottom + 2))
    width, height = [round(n * SCALE) for n in (box[2] - box[0], box[3] - box[1])]
    crop = image.crop(box).resize((width, height), Image.Resampling.LANCZOS)
    # Use actual rounded output dimensions when resolving normalized pivots.
    meta = {'ox': round((anchor - box[0]) / (box[2] - box[0]), 6),
            'oy': round((floor - box[1]) / (box[3] - box[1]), 6)}
    if floor > bottom:
        meta['lift'] = round((floor - bottom) * SCALE)
    if action != 'ko' and floor == bottom:
        meta['feet'] = [round((n - anchor) * SCALE) for n in (feet[0], feet[2])]
    return crop, meta


def shade(page, palette):
    # One palette for the entire fighter prevents color flicker between pages.
    # Alpha has its own ramp so the inking keeps soft edges at phone resolution.
    rgb = page.convert('RGB').quantize(palette=palette, dither=Image.Dither.NONE).convert('RGB')
    rgb.putalpha(page.getchannel('A').point(lambda a: round(a / 17) * 17))
    return rgb


def pack_clips(manifest, skin, base, clips, *, delivery=None):
    character = manifest['characters'][skin] = {}
    poses = []
    for action, relative_path in clips.items():
        folder = base / relative_path
        def sources(side):
            if folder.is_dir():
                return sorted(folder.rglob(f'*{side}/*.png'))
            return sorted((folder.parent / f'{folder.name}_{side}').glob('*.png'))

        left, right = sources('left'), sources('right')
        if not right or len(left) != len(right):
            raise RuntimeError(f'Unpaired frames for {skin}/{action}')
        for side in ('right', 'left'):
            character[f'{action}-{side}'] = []
        for index, (r, l) in enumerate(zip(right, left)):
            first = rgba(r)
            mirrored = first.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            for side, original, sign in [('right', first, 1), ('left', rgba(l), -1)]:
                key = f'{skin}:{action}:{side}:{index}'
                character[f'{action}-{side}'].append(key)
                if sign == -1 and original.size == mirrored.size and original.tobytes() == mirrored.tobytes():
                    # Phaser reflects the texture around its centre. Reflect its pivot too.
                    aliases = poses[-1][1]
                    meta = aliases[0][1]
                    flipped = {**meta, 'ox': round(1 - meta['ox'], 6), 'flip': True}
                    if 'feet' in meta:
                        flipped['feet'] = [-n for n in reversed(meta['feet'])]
                    aliases.append((key, flipped))
                else:
                    crop, meta = pose(original, skin, action, sign)
                    poses.append((crop, [(key, meta)]))

    sample = Image.new('RGB', (64 * 16, 96 * ((len(poses) + 15) // 16)))
    for i, (crop, _) in enumerate(poses):
        sample.paste(crop.resize((64, 96), Image.Resampling.NEAREST).convert('RGB'), (i % 16 * 64, i // 16 * 96))
    palette = sample.quantize(112, dither=Image.Dither.NONE)
    page = Image.new('RGBA', (SIZE, SIZE))
    frames = {}
    x = y = row_height = page_id = 0

    def flush():
        key = f'{skin}-{page_id}'
        bitmap = shade(page, palette)
        if delivery is not None:
            width = max(entry['frame']['x'] + entry['frame']['w'] for entry in frames.values())
            height = max(entry['frame']['y'] + entry['frame']['h'] for entry in frames.values())
            image = DELIVERY_OUT / 'combat' / f'{key}.webp'
            data = image.with_suffix('.json')
            save_exact(bitmap.crop((0, 0, width, height)), image)
            write_json(data, {'frames': frames, 'meta': {'image': image.name, 'size': {'w': width, 'h': height}, 'scale': '1'}})
            delivery['pages'][key] = {'image': image.relative_to(DELIVERY_OUT).as_posix(), 'data': data.relative_to(DELIVERY_OUT).as_posix()}
        else:
            OUT.mkdir(parents=True, exist_ok=True)
            bitmap.save(OUT / f'{key}.png', compress_level=6)
            write_json(OUT / f'{key}.json', {'frames': frames, 'meta': {'image': f'{key}.png', 'size': {'w': SIZE, 'h': SIZE}, 'scale': '1'}})
        manifest['pages'].append(key)

    for crop, aliases in poses:
        width, height = crop.size
        if x + width + 2 > SIZE:
            x = 0
            y += row_height + 2
            row_height = 0
        if y + height + 2 > SIZE:
            flush()
            page_id += 1
            page = Image.new('RGBA', (SIZE, SIZE))
            frames = {}
            x = y = row_height = 0
        page.paste(crop, (x, y))
        for key, meta in aliases:
            frames[key] = {
                'frame': {'x': x, 'y': y, 'w': width, 'h': height},
                'rotated': False, 'trimmed': False,
                'spriteSourceSize': {'x': 0, 'y': 0, 'w': width, 'h': height},
                'sourceSize': {'w': width, 'h': height},
            }
            manifest['frames'][key] = {'page': f'{skin}-{page_id}', **meta}
        x += width + 2
        row_height = max(row_height, height)
    flush()
    print(f'{skin}: {len(poses)} textures, {page_id+1} pages', flush=True)


def main():
    manifest = {'characters': {}, 'frames': {}, 'pages': []}
    pack_clips(manifest, 'player', ROOT / 'resourse/player', {**PLAYER_MOVEMENT, **PLAYER_FORWARD_DODGE, **MOVES})
    for skin, (folder, clips) in ENEMIES.items():
        pack_clips(manifest, skin, ROOT / 'resourse/enemy' / folder, clips)
    write_json(ROOT / 'src/assets/combatManifest.json', manifest)
    print(f'Packed {len(manifest["frames"])} poses into {len(manifest["pages"])} pages')


if __name__ == '__main__':
    main()
