"""Shared helpers for the Doughan Free Movie Workflow scripts.

Every script is run from the PROJECT folder (the one holding timeline.py,
narration.json, images/ and build/), e.g.

    cd my-film && python3 ~/skills/doughan-free-movie-workflow/scripts/render.py
"""
import os, sys, glob

PROJECT = os.getcwd()
if PROJECT not in sys.path:
    sys.path.insert(0, PROJECT)          # so `import timeline` finds the project's file

MODELS = os.environ.get('DFMW_MODELS', os.path.expanduser('~/.cache/doughan-free-movie'))
BUILD = os.path.join(PROJECT, 'build')
os.makedirs(BUILD, exist_ok=True)

FONT_DIRS = ['/usr/share/fonts/truetype/freefont', '/usr/share/fonts/truetype/liberation',
             '/usr/share/fonts/truetype/dejavu', '/Library/Fonts', '/System/Library/Fonts/Supplemental',
             'C:/Windows/Fonts']
FONT_CHOICES = {
    'serif': ['FreeSerif.ttf', 'LiberationSerif-Regular.ttf', 'DejaVuSerif.ttf', 'Georgia.ttf', 'georgia.ttf'],
    'serif_italic': ['FreeSerifItalic.ttf', 'LiberationSerif-Italic.ttf', 'DejaVuSerif-Italic.ttf', 'Georgia Italic.ttf', 'georgiai.ttf'],
    'serif_bold': ['FreeSerifBold.ttf', 'LiberationSerif-Bold.ttf', 'DejaVuSerif-Bold.ttf', 'Georgia Bold.ttf', 'georgiab.ttf'],
}

def font(kind):
    """Path of an installed serif font ('serif', 'serif_italic', 'serif_bold')."""
    for d in FONT_DIRS:
        for name in FONT_CHOICES[kind]:
            p = os.path.join(d, name)
            if os.path.exists(p):
                return p
    found = glob.glob('/usr/share/fonts/**/*.ttf', recursive=True)
    if found:
        return found[0]
    raise SystemExit('No TrueType font found: install fonts-freefont-ttf (apt) or set fonts in timeline.py')

def image_path(img_dir, name):
    """images/<name>.<jpg|jpeg|png|webp>"""
    for ext in ('.jpg', '.jpeg', '.png', '.webp', '.JPG', '.PNG'):
        p = os.path.join(img_dir, name + ext)
        if os.path.exists(p):
            return p
    raise SystemExit(f'Image "{name}" not found in {img_dir}')

def srt_time(x):
    ms = int(round(x * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f'{h:02d}:{m:02d}:{s:02d},{ms:03d}'

def ease(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)

def load_timeline():
    """The project's timeline.py (or another module named by DFMW_TIMELINE, e.g. a test variant)."""
    import importlib
    return importlib.import_module(os.environ.get('DFMW_TIMELINE', 'timeline'))
