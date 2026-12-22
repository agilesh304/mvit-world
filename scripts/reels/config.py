# ============================ EVERYTHING YOU MAY WANT TO CHANGE IS IN THIS ONE BLOCK ============================
# Change a line, run this cell, then run the cells named beside it. '\n' starts a new line on screen.
CONFIG = {
    # ---- The words (after a change: run "Titles, cut and export" only, about two minutes a reel)
    'words': {
        'santa': {
            'hook': 'SANTA TOOK\nA DETOUR',
            'badge': 'MVIT WORLD BETA',
            # one for each of the three middle shots, in order
            'features': ['50-PLAYER\nLIVE CAMPUS', 'PEN FIGHT\n1v1 LEAGUE\nBENCH DODGE', 'DODGE\nPT SIR'],
            'call': 'PLAY BETA NOW',
            'note': 'NO DOWNLOAD',
            'url': 'mvit-world.pages.dev',
        },
        'xmas': {
            'wish': 'Merry Christmas,\nMVITians',
            'tamil_on': True,
            'tamil': 'இனிய கிறிஸ்துமஸ் வாழ்த்துக்கள்',
            'invite': 'Hop into MVIT World Beta',
            'url': 'mvit-world.pages.dev',
            # New Year is still on Preview: switch this on once it is live
            'teaser_on': False,
            'teaser': 'New Year 2027 · Dec 30',
        },
    },

    # ---- The music (the same cell). Drop santa_bgm.mp3 / xmas_bgm.mp3 into the Drive folder and the cuts move onto their beats
    'music': {
        # no mp3 there: 'day', 'night' or 'chase' borrows that track from the app's own soundtrack; None plays the built-in carol
        # (Jingle Bells / Silent Night, both long out of copyright, made here note by note)
        'santa_app_track': None,
        'xmas_app_track': None,
        # where in your song to start, seconds; None finds the drop and puts it on the first cut
        'santa_start': None,
        'xmas_start': None,
        'effects': 0.5,  # whooshes on the cuts and a chime under the end card, 0 to 1
    },

    # ---- The look (after a change: run "GPU look", then "Titles, cut and export")
    'look': {
        'snow': 1.0,              # 0 none, 2 a blizzard
        'haze': 1.0,              # low mist lit by the tower, the tree and the headlight
        'glow': 1.0,              # bloom on fairy lights, windows and the lamp
        'depth_of_field': 1.0,
        'shutter_seconds': 0.011,  # motion blur: how long each frame's shutter stays open
        'grade': 1.0,             # warm lights against a cool evening
        'grain': 0.6,
        'smooth_30_to_60': True,  # frames recorded at 30 a second get one in between by optical flow (at 60 there is nothing to do)
    },

    # ---- Where the pictures come from
    'capture': {
        # 'build': Colab clones the branch, builds the game and films it. 'dist': the same from a dist.zip in the Drive folder.
        # 'url': films a Preview deploy that has ?reel= in it. 'packs': uses the frame packs already in Drive and films nothing
        'from': 'build',
        'repo': 'https://github.com/agilesh304/mvit-world.git',
        'branch': 'chore/mvit-beta-christmas-reels',
        'url': 'https://preview.mvit-world.pages.dev',
        'fps': 0,          # 0: 60 on the GPU, 30 where Chromium has to draw in software
        'supersample': 0,  # 0: drawn 1.5 times larger, then scaled down
    },

    'reels': ['santa', 'xmas'],
    'drive': '/content/drive/MyDrive/MVIT_Beta_Reels',
    'USE_BLENDER_CYCLES': False,  # an extra pass of ray-traced glass flakes near the lens (a 350 MB download, some 10 minutes more)
}
