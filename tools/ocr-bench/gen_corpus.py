"""Test lines for the reader benchmark, from public-domain books (NLTK's Project Gutenberg sample): the quoted speech
in novels reads like game subtitles. No game text is used. Usage: gen_corpus.py <gutenberg dir> <out.json>"""
import re, random, json, sys, os
random.seed(20261216)
src, out = sys.argv[1], sys.argv[2]
books = ['austen-emma', 'austen-persuasion', 'austen-sense', 'carroll-alice', 'chesterton-ball', 'chesterton-brown',
         'chesterton-thursday', 'edgeworth-parents', 'melville-moby_dick', 'bryant-stories', 'burgess-busterbrown']
NAMES = ['ALICE', 'Emma', 'Harriet', 'Turnbull', 'MacIan', 'Father Brown', 'Syme', 'Gregory', 'Ishmael', 'Queequeg',
         'Captain', 'Guard', 'Stranger', 'Officer', 'Mother', 'Driver', 'Old Man', 'Kid', 'Radio', 'Sergeant']
lines = []
for b in books:
    t = open(os.path.join(src, b + '.txt'), encoding='latin-1').read()
    t = re.sub(r'\s+', ' ', t)
    for q in re.findall(r'"([^"]{8,220})"', t):
        q = q.strip().replace('--', ' - ')
        for part in re.split(r'(?<=[.!?])\s+', q):
            part = part.strip(' ,;-')
            if 6 <= len(part) <= 120 and re.match(r"^[A-Za-z0-9 .,!?'\-:;()&]+$", part) and re.search('[a-z]', part):
                lines.append(part)
lines = sorted(set(lines)); random.shuffle(lines)
subs = []
for i, l in enumerate(lines[:400]):
    if random.random() < 0.35: l = random.choice(NAMES) + ': ' + l
    subs.append(l)
MENU = ['Continue', 'New Game', 'Load Game', 'Settings', 'Options', 'Controls', 'Audio', 'Display', 'Subtitles',
        'Language', 'Brightness', 'Back', 'Select', 'Confirm', 'Cancel', 'Quit to Main Menu', 'Inventory', 'Map',
        'Objectives', 'Skills', 'Upgrade', 'Equip', 'Unequip', 'Drop', 'Use', 'Inspect', 'Craft', 'Sell', 'Buy',
        'Fast Travel', 'Save Game', 'Autosave', 'Difficulty', 'Camera Sensitivity', 'Invert Y Axis', 'Vibration',
        'Master Volume', 'Music Volume', 'Dialogue Volume', 'Subtitle Size', 'Field of View', 'Motion Blur',
        'Restore Defaults', 'Apply Changes', 'Photo Mode', 'Weapon Wheel', 'Health', 'Stamina', 'Armor', 'Ammo',
        'Reload', 'Sprint', 'Crouch', 'Interact', 'Hold to Skip', 'Press to Continue', 'Mission Failed',
        'Mission Complete', 'New Area Discovered', 'Level Up', 'Quest Updated', 'Achievement Unlocked',
        'Objective', 'Follow the target', 'Go to the marked location', 'Find a way inside', 'Talk to the guard',
        'Escape the police', 'Collect the package', 'Return to the safehouse', 'Defeat all enemies', 'Open the gate']
screen = []
for i in range(200):
    r = random.random()
    if r < 0.45: s = random.choice(MENU)
    elif r < 0.7: s = random.choice(MENU) + ' ' + str(random.randint(1, 20)) + ' / ' + str(random.randint(20, 40))
    elif r < 0.85: s = 'Objective: ' + random.choice(MENU[-10:]).lower()
    else: s = random.choice(lines[400:]).split(',')[0][:50]
    screen.append(s.strip())
json.dump({'subs': subs, 'screen': screen}, open(out, 'w'), indent=0)
print(len(subs), len(screen), subs[:5], screen[:5])
