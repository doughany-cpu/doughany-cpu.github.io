"""timeline.py: the edit decision list for one film (worked example: "The Undiscovered Isles").

Copy this file into your project folder next to narration.json and images/, then edit it.
All times are seconds from the start of the film.
"""
TITLE = 'The Undiscovered Isles'
IMG = 'images/'            # paintings: images/1.jpg, images/2.jpg ... (any of .jpg .png .webp)
FPS = 30
W, H = 1920, 1080          # 16:9 master. (1080, 1920) renders a vertical film directly.
GRAIN = 0.018              # film grain (0 = none, smaller files)
PARALLAX = (26.0, 0.05)    # default depth move per shot: (lateral pixels, dolly). Override per shot with fx 'par'.

# ---------------------------------------------------------------------------------------------
# SHOTS: (name, image, start, end, rect_from, rect_to, transition_in, fx)
#   rect = (cx, cy, w): centre and visible width as fractions of the painting (w=1.0 = full width).
#          The camera eases from rect_from to rect_to; smaller w = closer. Pan + zoom also steer the 3D move.
#   transition_in: ('x', secs) crossfade | ('cut',) | ('flash',) white flash cut | ('black', secs) fade up from black
#   fx (all optional):
#     'fog': (amount 0-0.5, (r,g,b))    fog drifting between depth layers (behind the characters)
#     'glow': [(x, y, strength), ...]   flickering lantern/candle glow at painting fractions
#     'leaves' | 'embers' | 'motes' | 'dust' | 'snow': 1    particles
#     'star': (t0, t1, (x0,y0), (x1,y1))  a bright head + trail travelling across the painting
#     'pulse': (x, y)                    breathing glow (orb, fire)
#     'bloom': t                         warm full-frame flare at time t (a "blaze" moment)
#     'dim': 1                           darker, cooler version of the painting (before a light comes on)
#     'par': (lateral_px, dolly)         stronger/weaker 3D move;  'focus': 0-1 depth that stays still (default .55)
#   A gap between two shots fades the first one to black (use it for "years later").
# ---------------------------------------------------------------------------------------------
SHOTS = [
 ('s01a','1',   4.5,   9.0, (.50,.50,1.0),(.50,.52,.92), ('black',3.0), {'fog':(0.4,(0.86, 0.86, 0.88)),'glow':[(.475,.66,.9)]}),
 ('s01b','1',   9.0,  28.5, (.46,.50,.86),(.40,.53,.62), ('x',1.5), {'fog':(0.4,(0.86, 0.86, 0.88)),'glow':[(.475,.66,.9)]}),
 ('s02', '4',  28.5,  40.0, (.50,.55,1.0),(.50,.44,.66), ('x',1.4), {'fog':(0.3,(0.62, 0.64, 0.66)),'glow':[(.555,.71,.35)]}),
 ('s03', '2',  40.0,  51.5, (.50,.74,1.0),(.50,.30,1.0), ('x',1.2), {'glow':[(.565,.66,.6)],'dust':1}),
 ('s04', '3',  51.5,  61.5, (.50,.50,.70),(.50,.50,1.0), ('x',1.2), {}),
 ('s05a','14', 61.5,  70.0, (.50,.22,.60),(.50,.26,.54), ('x',1.2), {'dim':1,'dust':1}),
 ('s05b','14', 70.0,  79.9, (.66,.58,.56),(.63,.57,.46), ('x',1.0), {'dim':1,'dust':1}),
 ('s05c','14', 79.9,  85.5, (.50,.52,.72),(.50,.50,1.0), ('flash',), {'embers':1}),
 ('s06', '8',  85.5,  92.5, (.50,.50,1.0),(.50,.47,.84), ('x',2.6), {}),
 ('s07', '5',  92.5,  98.5, (.62,.45,.74),(.46,.50,.80), ('x',1.4), {'fog':(0.18,(0.22, 0.3, 0.44)),}),
 ('s08', '6',  98.5, 104.0, (.50,.52,1.0),(.53,.47,.82), ('x',1.2), {'glow':[(.806,.55,.9)]}),
 ('s09', '9', 104.0, 110.5, (.50,.50,1.0),(.56,.52,.88), ('x',1.0), {'star':(104.9,109.9,(.515,.225),(.715,.765))}),
 ('s10', '10',110.5, 116.0, (.50,.56,.80),(.50,.62,.64), ('flash',), {'fog':(0.22,(0.22, 0.3, 0.44)),'pulse':(.50,.68),'embers':1}),
 ('s11', '7', 116.0, 121.5, (.50,.50,1.0),(.48,.58,.62), ('x',1.4), {'motes':1}),
 ('s12', '11',121.5, 126.5, (.50,.50,1.0),(.55,.50,.84), ('x',1.4), {'motes':1}),
 ('s13', '12',126.5, 132.0, (.44,.50,.84),(.60,.50,.78), ('x',1.4), {'glow':[(.155,.75,.5)],'motes':1}),
 ('s14', '13',132.0, 137.5, (.66,.55,.70),(.61,.60,.76), ('x',1.4), {'motes':1}),
 ('s15', '16',137.5, 143.5, (.55,.45,.86),(.60,.45,.74), ('x',2.0), {'motes':1}),
 ('s16', '15',143.5, 148.0, (.50,.30,1.0),(.50,.74,1.0), ('x',1.2), {'glow':[(.39,.47,.7)],'dust':1}),
 ('s17', '18',148.0, 152.5, (.60,.66,.60),(.60,.62,.67), ('x',1.2), {'fog':(0.32,(0.86, 0.86, 0.88)),}),
 ('s18', '17',152.5, 157.0, (.50,.50,1.0),(.45,.50,.80), ('x',1.2), {'fog':(0.25,(0.86, 0.86, 0.88)),'glow':[(.38,.69,.8)]}),
 ('s19', '22',157.0, 163.0, (.50,.30,.80),(.50,.56,.92), ('x',1.4), {'leaves':1,'glow':[(.41,.80,.5)]}),
 ('s20', '21',163.0, 167.5, (.50,.50,.88),(.51,.49,.60), ('x',1.2), {'glow':[(.52,.52,.5)],'motes':1}),
 ('s21', '24',167.5, 172.0, (.50,.50,.98),(.40,.50,.74), ('x',1.4), {'motes':1}),
 ('s22', '28',172.0, 178.0, (.50,.50,1.0),(.55,.62,.64), ('x',1.4), {'glow':[(.575,.58,.7)],'embers':1}),
 ('s23', '25',178.0, 183.5, (.50,.50,.86),(.55,.45,.70), ('x',1.4), {'leaves':1,'bloom':181.2}),
 ('s24', '27',183.5, 193.5, (.50,.50,1.0),(.49,.42,.66), ('x',1.8), {'fog':(0.15,(0.95, 0.85, 0.62)),'leaves':1,'glow':[(.388,.73,.8)]}),
 ('s25', '19',193.5, 198.0, (.50,.50,.98),(.50,.44,.80), ('x',2.0), {'motes':1}),
 ('s26', '23',198.0, 205.0, (.50,.55,1.0),(.50,.48,.70), ('x',2.0), {'fog':(0.18,(0.95, 0.85, 0.62)),'motes':1}),
 ('s27', '30',205.0, 214.5, (.50,.50,1.0),(.54,.60,.70), ('x',2.0), {'fog':(0.25,(0.75, 0.74, 0.7)),'leaves':1,'glow':[(.568,.60,1.0)]}),
 ('s28', '29',216.0, 235.5, (.60,.70,.58),(.50,.42,1.0), ('black',2.5), {'fog':(0.2,(0.95, 0.85, 0.62)),'leaves':1,'glow':[(.446,.63,.8)]}),
]
FADE_OUT = (233.5, 235.5)       # picture fades to black
TOTAL = 246.0

# Titles: key -> (start, end, [(text, 'serif'|'serif_italic'|'serif_bold', size_px, y_px, letter_spacing_px)])
TITLES = {
 'open': (1.2, 4.0, [('THE UNDISCOVERED ISLES', 'serif', 72, 450, 14), ('a short film', 'serif_italic', 32, 560, 0)]),
 'end': (236.5, 245.0, [('THE UNDISCOVERED ISLES', 'serif', 64, 400, 12),
                        ('Paintings: provided by the filmmaker', 'serif_italic', 28, 520, 0),
                        ('Narration: synthetic voice (Kokoro TTS)   ·   Score: composed in code', 'serif_italic', 28, 562, 0),
                        ('Animated with digital camera moves and light effects', 'serif_italic', 28, 604, 0)]),
}
SUBTITLE_TITLE_CARD = (0.9, 4.6)     # subtitles.py shows the title as cue 1 during this window

# Narration placement: (narration.json key, start seconds). Leave ~0.5 s of picture before and after each line.
VO = [('B',9.8),('C',29.3),('D',40.6),('E',52.1),('F1',62.2),('F2',70.4),('F3',78.7),
      ('G',87.5),('I',104.8),('J',116.6),('K',138.5),('L',144.0),('M',157.6),('N',168.0),
      ('O',178.8),('P',184.3),('Q',194.5),('R',206.0),('S1',219.0),('S2',225.0)]

# ---------------------------------------------------------------------------------------------
# SCORE: read by score.py. Line every swell and hit up with a picture moment.
# ---------------------------------------------------------------------------------------------
SCORE = {
 'progressions': [(0, 61.5, ['Dm', 'Bb', 'F', 'C'], 6.0),
                  (61.5, 79.9, ['Dm'], 18.4),                    # one held chord: tension before the lamp
                  (79.9, 116.0, ['Bb', 'F', 'C', 'Dm'], 6.0),
                  (116.0, 178.0, ['F', 'C', 'Dm', 'Bb'], 6.0),   # brighter: the tree grows
                  (178.0, 216.0, ['Gm', 'Bb', 'F', 'C'], 5.5),
                  (216.0, 228.0, ['Bb', 'F'], 6.0),
                  (228.0, TOTAL, ['D'], TOTAL - 228.0)],          # ends on D major
 'intensity': [(0, 0), (4, .6), (61, .7), (63, .1), (79.9, .1), (80.5, .8), (104, 1.0), (110.5, 1.5), (116, .8),
               (157, .5), (172, .3), (181.2, 1.3), (184, .4), (205, .5), (213, .05), (225, .5), (232, 1.0), (241, .6), (TOTAL, 0)],
 # explicit layer curves (override what intensity would give)
 'pad': [(0, 0), (4, .6), (28, .8), (61, .8), (63, .25), (79.9, .25), (80.5, 1), (104, 1.1), (110.5, 1.3), (116, .9), (143, .9),
         (157, .7), (172, .45), (178, .5), (181.2, 1.2), (184, .6), (205, .5), (213, .1), (216, .2), (225, .6), (230, .9), (240, .6), (TOTAL, 0)],
 'strings': [(0, 0), (79.9, 0), (80.5, .5), (92, .8), (104, 1.0), (110.4, 1.6), (112, 1.2), (116, .8), (143, .55), (157, .35), (172, .15),
             (178, .3), (181.2, 1.3), (184, .3), (205, .2), (214, 0), (224, 0), (230, .6), (240, .5), (TOTAL, 0)],
 'choir': [(0, 0), (90, 0), (95, .5), (104, .7), (110.5, 1.0), (116, .3), (130, .2), (181, .2), (181.5, .9), (184, .2),
           (193, .2), (196, 1.0), (205, .7), (213, 0), (228, 0), (232, .9), (241, .5), (TOTAL, 0)],
 'drone': [(0, 0), (3, .8), (61, .8), (62, 1.2), (79.9, 1.4), (80.3, .8), (116, .6), (178, .6), (182, 1.0), (205, .6), (214, .2),
           (226, .6), (TOTAL, 0)],
 'piano': [(0, 0), (0.5, 1), (61, 1), (62, .35), (79, .2), (80, .5), (104, .5), (110, .3), (116, .8), (143, 1), (172, .7),
           (178, .6), (183.5, 1), (205, .8), (214, .3), (216, 1), (TOTAL, 1)],
 'theme': [(69, 0), (65, 1.0), (67, 2.0), (62, 3.5)],          # A F G D
 'theme_at': [5.0, 145.0, 184.5, 217.0],
 'notes': [(0.8, 74, .35), (216.2, 74, .35)],                   # the opening note, and its return
 'arps': [(229.0, [78, 81, 86, 90], 0.6)],                      # final D-major arpeggio
 'hits': [('riser', 77.4, 2.5, .35), ('boom', 79.9, .55),        # the lamp catches
          ('shimmer', 87.0, 6.0, .05),                           # night sky
          ('shimmer', 104.6, 5.5, .10), ('riser', 107.5, 3.0, .3), ('boom', 110.5, .8),   # the star falls and lands
          ('riser', 179.4, 1.8, .25), ('boom', 181.2, .4), ('shimmer', 181.0, 3.0, .08)], # the tree blazes
 'ambience': {
   'sea': [(0, 0), (2, .5), (28, .5), (30, .9), (40, .3), (61, .1), (85, .1), (98, .25), (116, .25), (143, .25), (148, .7),
           (157, .4), (183, .3), (205, .25), (214, .4), (216, .8), (235, .6), (TOTAL, .4)],
   'wind': [(0, 0), (27, 0), (30, 1), (39, .6), (41, 0), (TOTAL, 0)],
 },
}
MUSIC_GAIN, SFX_GAIN = 0.62, 0.42

# ---------------------------------------------------------------------------------------------
# REEL: vertical 1080x1920 cut for Instagram / TikTok / Shorts (reel.py). ~60 s.
#   (film_in, film_out, crop_centre_x_start, crop_centre_x_end) in master pixels (0-1920).
#   Cut in the silences between narration sentences; read the times from the .srt.
# ---------------------------------------------------------------------------------------------
REEL = {
 'segments': [(22.8, 28.8, 760, 1000), (66.4, 70.2, 450, 1470), (73.7, 79.9, 880, 940), (79.9, 83.4, 960, 960),
              (87.1, 90.8, 920, 1080), (104.4, 110.5, 1000, 1180), (110.5, 113.2, 970, 970), (116.4, 121.5, 1140, 1140),
              (121.5, 128.6, 350, 1100), (178.4, 183.6, 960, 960), (224.8, 233.0, 1250, 1550)],
 'end_card': 2.6,
 'end_lines': ['THE UNDISCOVERED ISLES', 'a short film', 'Full film  ·  link in bio'],
}
