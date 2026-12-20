"""Pack original combat frames without changing sources. Requires Pillow.
Run from repository root: python tools/build_combat_atlases.py
Crops transparent margins and scales to the game's on-screen resolution.
Metadata preserves a common body root, ground level, and airborne poses.
"""
import json
from pathlib import Path
from PIL import Image
from build_delivery_assets import OUT as DELIVERY_OUT, save_exact, write_json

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


def pack_clips(manifest, skin, base, clips, page_id=0, *, preserve_colors=False,
               delivery=None, body_offset=None, floor=None):
    """Append clips to a fighter, starting on a new page."""
    OUT.mkdir(parents=True, exist_ok=True)
    character = manifest['characters'].setdefault(skin, {})
    page = Image.new('RGBA', (SIZE, SIZE))
    frames = {}
    x = y = row_height = 0

    def flush():
        if not frames:
            return
        key = f'{skin}-{page_id}'
        if delivery is not None:
            width = max(entry['frame']['x'] + entry['frame']['w'] for entry in frames.values())
            height = max(entry['frame']['y'] + entry['frame']['h'] for entry in frames.values())
            image = DELIVERY_OUT / 'combat' / f'{key}.webp'
            data = image.with_suffix('.json')
            save_exact(page.crop((0, 0, width, height)), image)
            write_json(data, {'frames': frames, 'meta': {'image': image.name, 'size': {'w': width, 'h': height}, 'scale': '1'}})
            delivery['pages'][key] = {'image': image.relative_to(DELIVERY_OUT).as_posix(), 'data': data.relative_to(DELIVERY_OUT).as_posix()}
            manifest['pages'].append(key)
            return
        bitmap = page if preserve_colors else page.quantize(
            colors=128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE,
        )
        bitmap.save(OUT / f'{key}.png', optimize=True)
        data = {'frames': frames, 'meta': {'image': f'{key}.png', 'size': {'w': SIZE, 'h': SIZE}, 'scale': '1'}}
        (OUT / f'{key}.json').write_text(json.dumps(data), encoding='utf-8')
        manifest['pages'].append(key)

    for action, relative_path in clips.items():
        folder = base / relative_path
        if folder.is_dir() and any(folder.glob('*.png')):
            raise RuntimeError(f'Expected direction directories in {folder}')
        for direction in ('left', 'right'):
            if action == 'walk' and skin == 'player':
                candidates = sorted((base / 'combat_move' / f'combat_move_{direction}').glob('*.png'))
            elif folder.is_dir():
                candidates = sorted(folder.rglob(f'*{direction}/*.png'))
            else:
                candidates = sorted((folder.parent / f'{folder.name}_{direction}').glob('*.png'))
            if not candidates:
                raise RuntimeError(f'Missing {skin}/{action}/{direction}: {folder}')

            # Keep the complete forward dodge. Existing clips retain their sampled poses.
            limit = len(candidates) if delivery is not None or action == 'dodge-forward' else min(12, len(candidates))
            indices = [round(i * (len(candidates) - 1) / max(1, limit - 1)) for i in range(limit)]
            clip = []
            for logical, index in enumerate(indices):
                path = candidates[index]
                with Image.open(path) as source:
                    image = source.convert('RGBA')
                box = image.getbbox()
                if not box:
                    raise RuntimeError(f'Empty frame {path}')
                crop = image.crop(box)
                width = max(1, round(crop.width * SCALE))
                height = max(1, round(crop.height * SCALE))
                crop = crop.resize((width, height), Image.Resampling.NEAREST)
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

                key = f'{skin}:{action}:{direction}:{logical}'
                page.alpha_composite(crop, (x, y))
                frames[key] = {
                    'frame': {'x': x, 'y': y, 'w': width, 'h': height},
                    'rotated': False,
                    'trimmed': False,
                    'spriteSourceSize': {'x': 0, 'y': 0, 'w': width, 'h': height},
                    'sourceSize': {'w': width, 'h': height},
                }
                # Offset from the mirrored idle stance, independent of pose or canvas width.
                offset = BODY_OFFSETS[skin] if body_offset is None else body_offset
                anchor_x = image.width / 2 + (-offset if direction == 'right' else offset)
                anchor_y = box[3] if box[3] >= 590 else (604 if skin == 'player' else 601)
                if skin == 'player' and action in ('idle', 'dodge-forward'):
                    # The first and last dash frames are the idle pose. A single floor reference
                    # also preserves the lift in the middle of the dash instead of snapping feet down.
                    anchor_y = 624
                if floor is not None:
                    anchor_y = floor
                manifest['frames'][key] = {
                    'page': f'{skin}-{page_id}',
                    'ox': (anchor_x - box[0]) * SCALE / width,
                    'oy': (anchor_y - box[1]) * SCALE / height,
                }
                clip.append(key)
                x += width + 2
                row_height = max(row_height, height)
            character[f'{action}-{direction}'] = clip
    flush()


def pack_forward_dodge(manifest):
    # Start a fresh page so adding the dash never repacks existing player frames.
    page_id = 1 + max(int(key.removeprefix('player-')) for key in manifest['pages'] if key.startswith('player-'))
    pack_clips(manifest, 'player', ROOT / 'resourse/player', PLAYER_FORWARD_DODGE, page_id, preserve_colors=True)


def main():
    manifest = {'characters': {}, 'frames': {}, 'pages': []}
    pack_clips(manifest, 'player', ROOT / 'resourse/player', {**PLAYER_MOVEMENT, **MOVES})
    for skin, (folder, clips) in ENEMIES.items():
        pack_clips(manifest, skin, ROOT / 'resourse/enemy' / folder, clips)
    pack_forward_dodge(manifest)
    (ROOT / 'src/assets/combatManifest.json').write_text(json.dumps(manifest, separators=(',', ':')), encoding='utf-8')
    print(f'Packed {len(manifest["frames"])} poses into {len(manifest["pages"])} pages')


if __name__ == '__main__':
    main()
