"""Pack the player's optional skins from resourse/player_skins into WebP atlases."""
from build_combat_atlases import MOVES, PLAYER_FORWARD_DODGE, PLAYER_MOVEMENT, pack_clips
from build_delivery_assets import OUT, ROOT, pack_group, rgba, save_exact, write_json


def build() -> None:
    delivery = {'groups': {}, 'frames': {}, 'pages': {}, 'portraits': {}, 'getUpFrames': {}}
    combat = {'pages': [], 'frames': {}, 'characters': {}}
    for skin, folder, offset, floor in (
        ('new-year', 'new_year', 41.5, 624),
        ('funny', 'funny', 41.5, 601),
    ):
        base = ROOT / 'resourse/player_skins' / folder
        art = f'skin-{skin}'
        walk = [(
            f'{art}-{action}-{direction}-{index + 1:02}',
            source,
        ) for action in ('idle', 'walk') for direction in ('left', 'right')
            for index, source in enumerate(sorted((base / action / f'{action}_{direction}').glob('*.png')))]
        assert len(walk) == 48
        pack_group(delivery, f'{art}-exploration', walk, 'skins')

        gym = []
        for folder_path, clip, pattern in (
            ('with_bench/prepare', 'prepare', 'prepare_*.png'),
            ('press/press', 'press', 'press_*.png'),
            ('get_up/finish', 'get_up', 'finish_*.png'),
        ):
            sources = sorted((base / 'gym' / folder_path).glob(pattern))
            assert sources, folder_path
            if clip == 'prepare':
                assert len(sources) == 25
            if clip == 'press':
                assert len(sources) == 97
                sources = sources[::2]
            if clip == 'get_up':
                delivery['getUpFrames'][skin] = len(sources)
            gym.extend((
                f'{art}-gym-{clip}_{int(source.stem.rsplit("_", 1)[1]):0{3 if clip == "press" else 2}d}', source
            ) for source in sources)
        pack_group(delivery, f'{art}-gym', gym, 'skins')

        moves = {move: f'{style}/combat_{name}' for move, path in MOVES.items()
                 for style, name in [path.replace('roudhouse', 'roundhouse').split('/')]}
        if skin == 'funny':
            # This artwork supplies a boxing cross in the third boxing slot.
            moves['uppercut'] = 'Boxing/combat_cross'
        movement = {**PLAYER_MOVEMENT, **PLAYER_FORWARD_DODGE}
        if skin == 'funny':
            movement['walk'] = 'combat_move/walk'
        pack_clips(combat, art, base, {**movement, **moves}, delivery=delivery, body_offset=offset, floor=floor)

        portrait = rgba(base / 'idle/idle_right/idle_00.png')
        portrait = portrait.crop(portrait.getbbox())
        path = OUT / 'skins' / f'{art}-preview.webp'
        save_exact(portrait, path)
        delivery['portraits'][skin] = path.relative_to(OUT).as_posix()
        print(f'{skin}: {len(walk)} exploration, {len(gym)} bench and {sum(map(len, combat["characters"][art].values()))} combat frames', flush=True)

    write_json(ROOT / 'src/assets/playerSkinManifest.json', {'delivery': delivery, 'combat': combat})


if __name__ == '__main__':
    build()
