# Generates the pages of davidliu.work as plain HTML: home, resume, projects,
# hobbies (and every hobby page), brain and notes. The case studies (tethos,
# dashboard, rag, kunlun) and 404 are written by hand; this only bumps their
# asset versions. Bump the V_ numbers when the CSS or JS changes.
# Run: python3 tools/build.py
import json, os, re, sys

REPO = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V_CSS, V_TALKCSS, V_JS, V_TALK = 91, 23, 53, 77
V_TRACK = 2
V_PIECE = 70  # bump when anything in /play/ or /3d/ changes
V_OG = 3  # bump when og.png is redone (tools/og.html), so link previews refetch it

ICONS = {
  'home': '<path d="M4 10.5L12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19z"/>',
  'resume': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  'projects': '<path d="M8.5 8l-4 4 4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13"/>',
  'hobbies': '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/>',
  'brain': '<circle cx="6" cy="7" r="2.2"/><circle cx="18" cy="6" r="2.2"/><circle cx="12" cy="17.5" r="2.2"/><path d="M8.2 6.7l7.6-.5M7.2 9l3.6 6.6M17 8.1l-3.9 7.4"/>',
  'notes': '<path d="M5 4.5h14a1 1 0 0 1 1 1V15l-5.5 5.5H5a1 1 0 0 1-1-1v-14a1 1 0 0 1 1-1z"/><path d="M14.5 20.5V16a1 1 0 0 1 1-1H20M8 9h8M8 12.5h5"/>',
  'email': '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  'messages': '<path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5h-8.5L6 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V6.5A1.5 1.5 0 0 1 5 5z"/><path d="M8 9.5h8M8 12.5h5"/>',
}
RAIL = [('home', '/', 'Home'), ('resume', '/resume/', 'Resume'), ('projects', '/projects/', 'Projects'), ('hobbies', '/hobbies/', 'Hobbies'), ('brain', '/brain/', 'Brain'), ('notes', '/notes/', 'Notes')]


def rail(on):
    out = ['  <nav class="rail" aria-label="Pages">']
    for key, href, name in RAIL:
        cur = ' class="on" aria-current="page"' if key == on else ''
        out.append(f'    <a href="{href}"{cur}><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[key]}</svg><span>{name}</span></a>')
    out.append('    <span class="sep" aria-hidden="true"></span>')
    cur = ' class="on" aria-current="page"' if on == 'messages' else ''
    out.append(f'    <a href="/messages/"{cur}><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS["messages"]}</svg><span>Messages</span></a>')
    out.append('  </nav>')
    return '\n'.join(out) + '\n'


TOP = '''    <header class="top">
      <a class="me" href="/">David Liu</a>
      <span class="what">Software engineer</span>
      <div class="end">
        <span class="where">Toronto <span id="clock">--:--</span><span id="ahead"></span></span>
        <button class="theme-toggle" aria-label="Toggle theme" type="button">
          <svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
          <svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
        </button>
      </div>
    </header>
'''

# The "." favicon as files (icon.svg is the same SVG the pages used inline),
# shared by page() and the hand-written pages.
ICON_LINKS = '''  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="icon" href="/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
'''

LDJSON = '''  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Person",
    "name": "David Liu",
    "url": "https://davidliu.work/",
    "jobTitle": "Software Engineer",
    "email": "mailto:davidliu8473@gmail.com",
    "alumniOf": { "@type": "CollegeOrUniversity", "name": "University of Western Ontario" },
    "worksFor": { "@type": "Organization", "name": "Tethos", "url": "https://tethos.ca" },
    "sameAs": ["https://github.com/dahan8473", "https://x.com/davidliu8473", "https://www.linkedin.com/in/davidmakesmoves"]
  }
  </script>
'''


def short(desc, n=160):
    # Search results cut descriptions near 160 characters: end on a sentence
    # if one fits, else on a word.
    if len(desc) <= n:
        return desc
    cut = desc[:n]
    end = cut.rfind('. ')
    return cut[:end + 1] if end > 60 else cut[:cut.rfind(' ')].rstrip(',;:') + '…'


def page(path, title, desc, body, on, cls='', wide=False, back=None, ld=False):
    desc = short(desc)
    full = 'David Liu' if title == 'David Liu' else f'{title} · David Liu'
    back_html = f'    <a class="back" href="{back[0]}">&#8592; {back[1]}</a>\n' if back else ''
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{full}</title>
  <meta name="description" content="{desc}">
  <link rel="canonical" href="https://davidliu.work{path}">

  <meta property="og:type" content="website">
  <meta property="og:site_name" content="David Liu">
  <meta property="og:url" content="https://davidliu.work{path}">
  <meta property="og:title" content="{full}">
  <meta property="og:description" content="{desc}">
  <meta property="og:image" content="https://davidliu.work/og.png?v={V_OG}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="David Liu. davidliu.work">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@davidliu8473">
  <meta name="twitter:creator" content="@davidliu8473">
  <meta name="twitter:title" content="{full}">
  <meta name="twitter:description" content="{desc}">
  <meta name="twitter:image" content="https://davidliu.work/og.png?v={V_OG}">

{ICON_LINKS}  <link rel="stylesheet" href="/styles.css?v={V_CSS}">
  <link rel="stylesheet" href="/talk/talk.css?v={V_TALKCSS}">
{LDJSON if ld else ''}  <script>
    (function () {{
      var stored = null;
      try {{ stored = localStorage.getItem('theme'); }} catch (e) {{}}
      // Dark unless they've picked light with the toggle.
      document.documentElement.setAttribute('data-theme', stored || 'dark');
    }})();
  </script>
</head>
<body{f' class="{cls}"' if cls else ''}>
  <a class="skip" href="#main">Skip to content</a>

{rail(on)}
  <div class="page{' wide' if wide else ''}">
{TOP}{back_html}
    <main id="main">
{body}    </main>

    <footer class="foot">
      <span>&copy; 2026 David Liu</span>
      <a class="ln" href="/privacy/">Privacy</a>
    </footer>
  </div>

  <script src="/site.js?v={V_JS}"></script>
  <script src="/talk/talk.js?v={V_TALK}"></script>
  <script type="module" src="/track.js?v={V_TRACK}"></script>
</body>
</html>
'''


PAGES = []  # every page written, in order, for the sitemap


def write(rel, html):
    p = os.path.join(REPO, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w').write(html)
    if rel.endswith('index.html') and rel not in PAGES:
        PAGES.append(rel)
    print('wrote', rel)


def ext(href, text):
    return f'<a class="ln out" href="{href}">{text}</a>'


def link(href, text):
    return f'<a class="ln" href="{href}">{text}</a>'


# ---- Home -------------------------------------------------------------------

home = '      <section class="hp-hero" data-t="now" aria-labelledby="hp-h">\n        <h1 id="hp-h" class="hp-say">Software engineer at Western. Sixteen months at J.D.&nbsp;Power, founder of Tethos, first place at Hack the North.</h1>\n        <div class="hp-sub">\n          <p>I\'m looking for a <em>software engineering internship for Summer 2027</em>. I\'m a serial builder, so most of my weird ideas end up shipped. The floating head is an AI version of me; ask it anything.</p>\n          <p class="hp-acts"><a class="ln" href="/resume-swe.pdf">Resume (PDF)</a><a class="ln" href="mailto:davidliu8473@gmail.com">Email</a><a class="ln out" href="https://github.com/dahan8473">GitHub</a><a class="ln out" href="https://www.linkedin.com/in/davidmakesmoves">LinkedIn</a></p>\n        </div>\n      </section>\n\n      <section class="hp-sec" id="work" data-t="work" aria-labelledby="work-h">\n        <h2 id="work-h">Work</h2>\n        <div class="hp-body">\n        <ol class="hp-list">\n          <li><a class="hp-row" href="/projects/#hackthenorth"><span class="hp-y">2026</span><span class="hp-w"><span class="hp-n">Among Us IRL</span><span class="hp-l">Real-life Among Us on Hack the North badges</span></span><span class="hp-r"><span class="hp-t tag-won">1st, Hack the North</span></span></a></li>\n          <li><a class="hp-row" href="/projects/#biopilot"><span class="hp-y">2026</span><span class="hp-w"><span class="hp-n">biopilot</span><span class="hp-l">Drone footage in, crop-health maps out</span></span><span class="hp-r"><span class="hp-t tag-placed">2nd, TELUS AI</span></span></a></li>\n          <li><a class="hp-row" href="/projects/#tethos-platform"><span class="hp-y">2026</span><span class="hp-w"><span class="hp-n">Tethos Island</span><span class="hp-l">A multiplayer browser game for Tethos members, built solo</span></span><span class="hp-r">Game, server, art</span></a></li>\n          <li><a class="hp-row" href="/projects/#wren"><span class="hp-y">2026</span><span class="hp-w"><span class="hp-n">Wren</span><span class="hp-l">My startup: a small nonprofit, run from one place</span></span><span class="hp-r">Opens January</span></a></li>\n          <li><a class="hp-row" href="/projects/#this-site"><span class="hp-y">2026</span><span class="hp-w"><span class="hp-n">davidliu.work</span><span class="hp-l">This site, and the AI head that talks like me</span></span><span class="hp-r">Live</span></a></li>\n          <li><a class="hp-row" href="/projects/#wec"><span class="hp-y">2024</span><span class="hp-w"><span class="hp-n">WEC 2024</span><span class="hp-l">Our Western Engineering Competition entry, in Unity</span></span><span class="hp-r"><span class="hp-t tag-placed">Finalist</span></span></a></li>\n        </ol>\n        <p class="hp-more"><a class="ln" href="/projects/">All 20 projects &#8594;</a></p>\n        </div>\n      </section>\n\n      <section class="hp-sec" id="experience" data-t="experience" aria-labelledby="experience-h">\n        <h2 id="experience-h">Experience</h2>\n        <div class="hp-body">\n        <ol class="hp-list">\n          <li><a class="hp-row" href="/resume/"><span class="hp-y">2025</span><span class="hp-w"><span class="hp-n">J.D. Power</span><span class="hp-l">Software Engineering Intern. Java, Spring Boot and Kubernetes across five Stellantis brands</span></span><span class="hp-r">16 months</span></a></li>\n          <li><a class="hp-row" href="/tethos/"><span class="hp-y">2024</span><span class="hp-w"><span class="hp-n">Tethos</span><span class="hp-l">Founder and President. 100+ student developers building free software for nonprofits</span></span><span class="hp-r">$500k+ saved</span></a></li>\n        </ol>\n        <p class="hp-more">Also top 5 at UofTHacks. <a class="ln" href="/resume/">Full resume &#8594;</a></p>\n        </div>\n      </section>\n\n      <section class="hp-sec" id="soul" data-t="soul" aria-labelledby="soul-h">\n        <h2 id="soul-h">Soul</h2>\n        <div class="hp-body">\n        <ol class="hp-list">\n          <li><div class="hp-row"><span class="hp-y">2026</span><span class="hp-w"><span class="hp-n">Hack Western</span><span class="hp-l">Mentor</span></span><span class="hp-r">Nov 2026</span></div></li>\n          <li><a class="hp-row" href="/soul/#commonground"><span class="hp-y">2026</span><span class="hp-w"><span class="hp-n">Common Ground</span><span class="hp-l">Made sandwiches for people experiencing homelessness, with Tethos</span></span><span class="hp-r">Nov 2026</span></a></li>\n          <li><a class="hp-row" href="/soul/#certificates"><span class="hp-y">2025</span><span class="hp-w"><span class="hp-n">Web Summit</span><span class="hp-l">Volunteer, two years running</span></span><span class="hp-r">2025, 2026</span></a></li>\n          <li><div class="hp-row"><span class="hp-y">2025</span><span class="hp-w"><span class="hp-n">Ignition Hacks</span><span class="hp-l">Judge</span></span><span class="hp-r">Aug 2025</span></div></li>\n          <li><div class="hp-row"><span class="hp-y">2023</span><span class="hp-w"><span class="hp-n">Western Founders Network</span><span class="hp-l">Vice President of Education, before that Director of Education</span></span><span class="hp-r">9 months</span></div></li>\n          <li><div class="hp-row"><span class="hp-y">2022</span><span class="hp-w"><span class="hp-n">Western Engineering Satellite Team</span><span class="hp-l">Command and Data Handling Developer, cFS and C</span></span><span class="hp-r">1 year</span></div></li>\n          <li><div class="hp-row"><span class="hp-y">2020</span><span class="hp-w"><span class="hp-n">Sunshine Band Club</span><span class="hp-l">Founder</span></span><span class="hp-r">3 years</span></div></li>\n        </ol>\n        <p class="hp-more"><a class="ln" href="/soul/">Photos from Common Ground &#8594;</a></p>\n        </div>\n      </section>\n\n      <section class="hp-sec hp-else" data-t="contact" aria-labelledby="else-h">\n        <h2 id="else-h">Elsewhere</h2>\n        <div class="hp-body">\n          <p class="hp-links"><a class="ln" href="/hobbies/">Hobbies</a><a class="ln" href="/brain/">Second brain</a><a class="ln" href="/notes/">Notes wall</a><a class="ln" href="/messages/">Message me</a><a class="ln out" href="https://x.com/davidliu8473">X</a></p>\n        </div>\n      </section>\n'

# Home rows: (year, name, line, right, link, peek picture). Pointing at a row
# floats its picture beside the cursor (site.js, peek).
def hp_rows(rows):
    out = ''
    for y, n, l, r, href, peek in rows:
        tag = 'a' if href else 'div'
        attrs = (f' href="{href}"' if href else '') + (f' data-peek="/media/work/peek/{peek}.webp"' if peek else '')
        out += f'          <li><{tag} class="hp-row"{attrs}><span class="hp-y">{y}</span><span class="hp-w"><span class="hp-n">{n}</span><span class="hp-l">{l}</span></span><span class="hp-r">{r}</span></{tag}></li>\n'
    return out
WON = lambda k, t: f'<span class="hp-t tag-{k}">{t}</span>'
NOW_ROWS = [
  (2027, 'NUS', 'Exchange in Singapore, studying computer science', 'Starts January', None, None),
  (2026, 'Tethos Island', 'A multiplayer browser game for Tethos members, built solo', 'Building', '/projects/#tethos-platform', 'tethos-platform'),
  (2026, 'Wren', 'My startup: a small nonprofit, run from one place', 'Opens January', '/projects/#wren', 'wren'),
  (2026, 'Kunlun', 'My clothing brand, built on Chinese mythology', 'Pre-launch', '/projects/#kunlun', 'kunlun'),
]
WORK_ROWS = [
  (2026, 'Among Us IRL', 'Real-life Among Us on Hack the North badges', WON('won', '1st, Hack the North'), '/projects/#hackthenorth', 'hackthenorth'),
  (2026, 'biopilot', 'Drone footage in, crop-health maps out', WON('placed', '2nd, TELUS AI'), '/projects/#biopilot', 'biopilot'),
  (2026, 'davidliu.work', 'This site, and the AI head that talks like me', '', '/projects/#this-site', 'this-site'),
  (2026, 'snake-and-commits', 'Your contribution graph as a game of Snake', '', '/projects/#snake', None),
  (2024, 'WEC 2024', 'Our Western Engineering Competition entry, in Unity', WON('placed', 'Finalist, WEC'), '/projects/#wec', None),
]
NOW_SEC = ('      <section class="hp-sec" id="now" data-t="current" aria-labelledby="now-h">\n        <h2 id="now-h">Now</h2>\n        <div class="hp-body">\n        <ol class="hp-list">\n'
           + hp_rows(NOW_ROWS) + '        </ol>\n        </div>\n      </section>\n\n')
_w0 = home.index('<section class="hp-sec" id="work"')
_l0, _l1 = home.index('<ol class="hp-list">', _w0), home.index('</ol>', _w0)
home = home[:_l0] + '<ol class="hp-list">\n' + hp_rows(WORK_ROWS) + '        ' + home[_l1:]
_s0 = home.index('      <section class="hp-sec" id="soul"')
home = home[:_s0] + home[home.index('</section>\n\n', _s0) + len('</section>\n\n'):]
# Order: Experience (jobs), Projects, then Now.
def _cut(h, sid):
    i = h.index(f'      <section class="hp-sec" id="{sid}"')
    j = h.index('</section>\n\n', i) + len('</section>\n\n')
    return h[:i] + h[j:], h[i:j], i
home, _work, _at = _cut(home, 'work')
home, _exp, _ = _cut(home, 'experience')
_work = _work.replace('<h2 id="work-h">Work</h2>', '<h2 id="work-h">Projects</h2>')
_exp = _exp.replace('<p class="hp-more">Also top 5 at UofTHacks. <a', '<p class="hp-more"><a').replace('<span class="hp-r">$500k+ saved</span>', '<span class="hp-r">2+ years</span>')
_exp = _exp.replace('        </ol>', hp_rows([
  (2024, 'Modern Engineering', 'Software and Robotics Engineering Intern. Programmed a UR5 robot arm in Python, with OpenCV for camera-guided stacking', '5 months', '/resume/', None),
  (2023, 'Tsinghua University', 'AI Research Assistant. Lip-sync research on Wav2Lip', '1 summer', '/resume/', None),
]) + '        </ol>', 1)
home = home[:_at] + _exp + _work + NOW_SEC + home[_at:]
home = home.replace('<a class="hp-row" href="/tethos/">', '<a class="hp-row" href="/tethos/" data-peek="/media/work/peek/tethos.webp">')
write('index.html', page('/', 'David Liu', 'Software engineering at Western. Founder of Tethos, a nonprofit where 100+ student developers have built free software for nonprofits. 16 months as a software engineering intern at J.D. Power.', home, 'home', cls='home', ld=True))


# ---- Resume -----------------------------------------------------------------

def item(t, lines, bullets=None, note=None, plain=False):
    """One resume entry. lines: list of (left, right) pairs; the first is the title row."""
    rows = []
    for i, (left, right) in enumerate(lines):
        cls = 'r-line first' if i == 0 else 'r-line'
        rows.append(f'          <div class="{cls}"><span>{left}</span><span class="t3">{right}</span></div>')
    bl = ''
    if bullets:
        bl = '\n          <ul class="r-bullets">\n' + '\n'.join(f'            <li>{b}</li>' for b in bullets) + '\n          </ul>'
    nt = ''
    if note:
        nt = '\n          <aside class="note"><div>\n' + '\n'.join(f'            {n}' for n in note) + '\n          </div></aside>'
    attrs = f' data-t="{t}"' if t else ''
    kind = 'r-item plain' if plain or not note else 'r-item'
    tab = '' if plain or not note else ' tabindex="0"'
    return f'        <div class="{kind}"{attrs}{tab}>\n' + '\n'.join(rows) + bl + nt + '\n        </div>\n'


# Mentoring and judging: hover each one for a photo. A photo shows up once
# it's in media/mentoring/<id>.webp.
def mentor(mid, text):
    src = f'/media/mentoring/{mid}.webp'
    if not os.path.exists(os.path.join(REPO, src.lstrip('/'))):
        return text
    return f'<span class="has-photo" data-photo="{src}">{text}</span>'


MENTORING = ', '.join(mentor(m, t) for m, t in [
    ('hack-western', 'Hack Western mentor'), ('western-ai', 'Western AI mentor'),
    ('ignition-hacks', 'Ignition Hacks judge'), ('muaythai-coach', 'Muay Thai beginner coach')])


def sec(sid, name, items):
    return f'      <section class="r-sec" id="{sid}" data-t="{sid}" aria-labelledby="{sid}-h">\n        <h2 id="{sid}-h">{name}</h2>\n' + ''.join(items) + '      </section>\n\n'


def img(src, alt, w, h):
    return f'<img src="{src}" alt="{alt}" width="{w}" height="{h}" loading="lazy">'


resume = '''      <header class="doc-head">
        <div>
          <h1>Resume</h1>
          <p class="hint"><span class="mouse">Hover over a line to see the story behind it. Click it to keep it open while you read.</span><span class="touch">Tap a line to see the story behind it.</span></p>
        </div>
        <p class="go"><a class="ln" href="/resume-swe.pdf">PDF</a></p>
      </header>

      <div class="doc">
'''
resume += sec('education', 'Education', [
  item('western', [('<b>Western University</b>', 'Sep 2022 – Apr 2028'), ('B.E.Sc. Software Engineering, co-op', 'London, ON')],
       note=['<p>Fourth year, graduating April 2028.</p>',
             '<p><span class="t1">This term</span> Artificial Intelligence, Software Testing, Multiagent Systems, and Information Security.</p>']),
])
resume += sec('experience', 'Experience', [
  item('jdpower', [('<b>J.D. Power</b>', 'May 2025 – Aug 2026'), ('Software Engineering Intern, 16-month co-op', 'London, ON')],
       ['Built and maintained <b>Java</b> and <b>Spring Boot</b> services on <b>Kubernetes</b> for pricing and parts analysis across five Stellantis brands: Jeep, Ram, Dodge, Chrysler and Maserati, spanning 10+ repos',
        'Diagnosed <b>MY2026</b> spec and pricing failures across service repos and the data pipeline, using browser network traces to isolate the failing service; fixed the data mappings and filters and cut launch errors',
        'Built a <b>Go</b> service and data pipeline that ingested, validated and loaded 20+ specs across five brands, automating spec intake; shipped through <b>GitLab</b> and <b>Jenkins</b> CI/CD and handled load tests and incident response',
        'Scanned 80+ repos with <b>TruffleHog</b>, remediated 2,000+ findings, and built a front-end dashboard to triage vulnerabilities and automate remediation; authored the <b>GitHub Copilot</b> research report that produced the scan findings'],
       note=['<p>Sixteen months on the team behind the Build &amp; Price sites. The Copilot report went to engineering leadership and was adopted.</p>',
             '<p>Also a Swagger UI security migration and CI/CD work.</p>',
             '<p class="stack">Java · Spring Boot · Kubernetes · Go · GitLab CI · Jenkins</p>']),
  item('modern', [('<b>Modern Engineering</b>', 'May – Sep 2024'), ('Software &amp; Robotics Engineering Intern', 'Delta, BC')],
       ['Programmed a UR5 collaborative robot arm in Python over RTDE: a six-program motion library for object retrieval, conveyor placement, part sanding, and camera-guided stacking with OpenCV'],
       note=['<p>Python talking to the arm directly over RTDE. OpenCV finds the parts for the stacking program.</p>',
             '<p class="stack">Python · RTDE · OpenCV</p>',
             '<p class="go">' + ext('https://github.com/dahan8473/ModernEngineering_UR', 'Code') + '</p>']),
  item('tsinghua', [('<b>Tsinghua University</b>', 'Summer 2023'), ('AI Research Assistant', 'Beijing')],
       note=['<p>A summer of lip-sync research on Wav2Lip.</p>']),
])
resume += sec('leadership', 'Leadership', [
  item('tethos', [('<b>Tethos</b>', 'May 2024 – now'), ('Founder and President', 'London, ON')],
       ["Solo-founded and scaled Western's largest student-run tech organization to 100+ developers and 150+ members across 2 chapters (Western, UBC), now a federally incorporated non-profit",
        'Delivered 20+ pro bono projects for nonprofits including World Vision, the Canadian Red Cross and the London Children\'s Museum, saving partners $500,000+',
        '<span data-t="genesis">Produced GENESIS, London\'s largest student demo day: 260+ attendees, 7 project demos, 8 sponsors and $12,000 raised</span>'],
       note=[img('/media/work/tethos-team.webp', 'The Tethos team in front of a Western University building', 1400, 934),
             '<p>Nonprofits apply, and teams of student PMs and developers build what they need for free.</p>',
             '<p class="go">' + link('/tethos/', 'Case study') + ext('https://tethos.ca', 'tethos.ca') + '</p>']),
  item('wfn', [('<b>Western Founders Network</b>', '2023 – 2025'), ('VP of Education', 'London, ON')],
       note=["<p>Ran Ontario's largest hackathon education event.</p>"]),
  item('mentoring', [('<b>Mentoring and judging</b>', ''), (MENTORING, '')], plain=True),
])
resume += sec('projects', 'Projects', [
  item('tethos-platform', [('<b>Tethos Island</b>, play.tethos.ca', 'May 2026 – now'), ('Next.js, TypeScript, Three.js, React Three Fiber, Colyseus, Supabase, PostgreSQL, Fly.io', '')],
       ['Built a browser multiplayer island for Tethos\'s 150+ members: a <b>Colyseus</b> server at 20 updates/sec with a 120-300 ms interpolation buffer, a 50-unit interest radius, and 30-player shards that cap at 40; a 40-player shard costs 3% more than a 24-player one',
        'Wrote the core world algorithms in <b>TypeScript</b>: <b>A*</b> with a binary heap and string pulling for 12 resident NPC schedules, a 47-tile autotiler with rotation canonicalization, an <b>O(n)</b> distance transform for shorelines, and a fixed-step 120 Hz character controller; merged terrain and cliff meshes to cut draw calls from 697 to 252',
        'Modeled the platform in <b>PostgreSQL</b> with 94 migrations and 131 tables behind 136 API routes; the server-authoritative economy runs through rate-limited RPCs and closed an item-duplication exploit, with 2,887 tests across 358 files',
        'Built 5 LLM NPCs with per-player memory: the server extracts structured facts from each chat, merges them into a memory set, and reloads them before the next conversation, with rate limits and a monthly interaction cap'],
       note=[img('/media/work/tethos-island/village.webp', 'Tethos Island: the village at golden hour', 1440, 860),
             '<p>The title screen is the real game running behind the menu, at whatever time it is in London right now.</p>',
             '<p class="go">' + ext('https://play.tethos.ca', 'Play it') + link('/dashboard/', 'How it works') + '</p>']),
  item('wren', [('<b>Wren</b>, multi-tenant nonprofit platform', '2026 – now'), ('TypeScript, Next.js, PostgreSQL, Supabase', '')],
       ['Built a multi-tenant SaaS on <b>Supabase Postgres</b>: row-level security on every table, isolation tests that prove cross-org reads fail, and a commit gate that blocks service-role use and unscoped views',
        'Routed every LLM call through one package with job-based model selection and a per-org <b>cost ledger</b>',
        'Built a spreadsheet intake with <b>PHI/SIN</b> guards, storage upload, commit and undo, backed by 10 migrations and 23 tests',
        'Built a staff access log and <b>/ops</b> review surface that records every staff read of an org, with org-scoped policies and an audit trail'],
       note=['<p>Operations software for small nonprofits. Private repo, demo on request.</p>',
             '<p class="stack">TypeScript · Next.js · PostgreSQL · Supabase</p>']),
  '        <p class="r-more"><a class="ln" href="/projects/">All projects, with the stack and the code &#8594;</a></p>\n',
])
resume += sec('awards', 'Awards', [
  item('award-htn', [('<b>Hack the North 2026</b>', '$2,500'), ('1st, Best Use of Solana and Badge Hack', '')],
       note=['<p>For Among Us IRL.</p>', '<p class="go">' + ext('https://devpost.com/software/among-us-lbrwjk', 'Devpost') + '</p>']),
  item('award-telus', [('<b>TELUS AI at the Edge of Innovation</b>', '$5,000'), ('2nd place, for biopilot', '')],
       note=[img('/media/work/biopilot-heatmap.webp', 'A crop-health heatmap over farm fields', 1200, 750),
             '<p>biopilot turns drone footage into crop-health maps.</p>',
             '<p class="go">' + ext('https://github.com/dahan8473/biopilot', 'Code') + '</p>']),
  item(None, [('<b>UofTHacks</b>', ''), ('Top 5 finalist', '')], plain=True),
  item('award-wec', [('<b>Western Engineering Competition</b>', ''), ('Finalist', '')],
       note=['<p>Code from our 2024 entry, built in Unity and C#.</p>', '<p class="go">' + ext('https://github.com/dahan8473/WEC_24', 'Code') + '</p>']),
  item('award-guitar', [('<b>NW Guitar Competition</b>', ''), ('2nd place, classical guitar. Also played Carnegie Hall', '')],
       note=['<p>Four recordings on the guitar page.</p>', '<p class="go">' + link('/hobbies/guitar/', 'Listen') + '</p>']),
])
resume += sec('skills', 'Skills', [
  item(None, [('<b>Languages</b>', ''), ('Python, Java, C++, Go, JavaScript, TypeScript, SQL, HTML/CSS', '')],
       note=['<p>Java and Go at J.D. Power. Python for the UR5 arm and every FastAPI backend. C++ on the Hack the North badges. TypeScript across Tethos and Wren. SQL in Postgres, with row-level security and server-side functions.</p>']),
  item(None, [('<b>Frameworks</b>', ''), ('React, Next.js, Node.js, Express, Spring Boot, FastAPI, Flask, React Three Fiber, GSAP, Framer Motion, Tailwind', '')],
       note=['<p>Spring Boot at J.D. Power. Next.js and FastAPI for Tethos and most hackathons. React Three Fiber for Tethos Island.</p>']),
  item(None, [('<b>AI and data</b>', ''), ('OpenAI, Anthropic and DeepSeek APIs, RAG, OpenCV, PyTorch, PostgreSQL, Supabase, MySQL, MongoDB', '')],
       note=['<p>RAG over Tethos\'s docs, YOLOv8 for biopilot, Claude Haiku 4.5 for the island NPCs, and DeepSeek for this site.</p>']),
  item(None, [('<b>Systems</b>', ''), ('ESP32/PlatformIO, Docker, Kubernetes, AWS, Linux, Git, GitLab CI, Jenkins, GitHub Actions, REST APIs', '')],
       note=['<p>Kubernetes and Go at J.D. Power, with GitLab and Jenkins CI/CD. Docker on Cloud Run for the RAG service. snake-and-commits is a GitHub Action. ESP32 and PlatformIO for the badges.</p>']),
])
resume += '      </div>\n'
write('resume/index.html', page('/resume/', 'Resume', "David Liu's resume. Software engineering at Western, 16 months at J.D. Power, founder of Tethos. Every line has the story behind it.", resume, 'resume', cls='resume', ))


# ---- Projects -----------------------------------------------------------------

# Notable achievements, coloured by how far a project went (the idea from
# Mat Burbano's portfolio: a colour per level, so the wins read at a glance).
# The same colours are used on the cards, in Details, in the index and on /quick/.
TIERS = [('won', 'Won'), ('placed', 'Placed'), ('demoed', 'Demoed'), ('live', 'Live')]
NOTABLE = {
  'hackthenorth': [('won', '1st, Hack the North'), ('demoed', 'Demoed at Socratica')],
  'biopilot': [('placed', '2nd, TELUS AI')],
  'wec': [('placed', 'Finalist, WEC')],
  'this-site': [('live', 'Live')],
  'snake': [('live', 'Live GitHub Action')],
}


def tag(kind, text):
    return f'<span class="tag tag-{kind}">{text}</span>'


def tags(t):
    return ''.join(tag(k, x) for k, x in NOTABLE.get(t, []))


def tier_key():
    return '<p class="tier-key" aria-label="Colour key">' + ''.join(f'<span class="tk tag-{k}">{label}</span>' for k, label in TIERS) + '</p>'


PROJ_BASE = {}


def proj(t, name, meta, line, desc, stack, links, shot, extra_cls='', status='done'):
    hrefs = [dict(zip(('href', 'text'), re.search(r'href="([^"]+)">([^<]+)<', l).groups())) for l in links]
    PROJ_BASE[t] = {'name': name, 'meta': meta, 'line': line, 'desc': desc, 'stack': stack.split(' · '), 'links': hrefs,
                    'shot': (re.search(r'src="([^"]+)"', shot).group(1) if shot else ''), 'ink': 'ink' in extra_cls}
    shot_cls = extra_cls.replace(' lead', '')
    shot_html = f'        <div class="shot{shot_cls}">{shot}</div>\n' if shot else ''
    return f'''      <article class="proj{' lead' if 'lead' in extra_cls else ''}" id="{t}" data-t="{t}" data-status="{status}">
{shot_html}        <div class="proj-head"><h2>{name}</h2><span class="t3">{meta}</span></div>
        <p class="t1">{line}</p>
{f'        <p class="tags">{tags(t)}</p>' + chr(10) if t in NOTABLE else ''}
{f'        <p>{desc}</p>' + chr(10) if 'lead' in extra_cls else ''}        <p class="stack">{stack}</p>
        <p class="go">{''.join(links)}</p>
      </article>
'''


def contrib_graph():
    """GitHub contributions as a 3D city: one box per day, height by count.
    Refreshes through the gh CLI when it can, otherwise draws the last saved
    copy in tools/contrib.json."""
    import subprocess, math
    cache = os.path.join(os.path.dirname(__file__), 'contrib.json')
    q = 'query{user(login:"dahan8473"){contributionsCollection{totalCommitContributions restrictedContributionsCount contributionCalendar{totalContributions weeks{contributionDays{date weekday contributionCount}}}}}}'
    try:
        out = subprocess.run(['gh', 'api', 'graphql', '-f', 'query=' + q], capture_output=True, text=True, timeout=20, check=True).stdout
        cc = json.loads(out)['data']['user']['contributionsCollection']
        with open(cache, 'w') as f: json.dump(cc, f, separators=(',', ':'))
    except Exception:
        if not os.path.exists(cache): return ''
        with open(cache) as f: cc = json.load(f)
        if 'contributionCalendar' not in cc: return ''
    cal = cc['contributionCalendar']
    days = [d for w in cal['weeks'] for d in w['contributionDays']]
    data = json.dumps({'start': days[0]['date'], 'c': [d['contributionCount'] for d in days]}, separators=(',', ':'))
    total = cal['totalContributions']
    return ('      <figure class="contrib">\n'
            f'        <div class="play" data-play="city" data-v="{V_PIECE}" role="img" aria-label="{total:,} GitHub contributions in the last year, one tower per day"><p class="piece-note">Building the city...</p><script type="application/json">{data}</script></div>\n'
            f'        <figcaption><span class="n">{total:,}</span> contributions on GitHub in the last year. <span class="city-hint">Click it to see the city.</span></figcaption>\n'
            '      </figure>\n\n')

projects = '''      <header class="doc-head">
        <div>
          <h1>Projects</h1>
          <p class="hint">What I've built, with the stack and the code.</p>
        </div>
        <p class="go"><a class="ln out" href="https://github.com/dahan8473">All of it on GitHub</a></p>
      </header>

''' + contrib_graph() + '''      <div class="p-work">
      <div class="ptabs" role="group" aria-label="Filter projects">
        <button type="button" class="ptab on" data-show="all" aria-pressed="true">All</button>
        <button type="button" class="ptab" data-show="building" aria-pressed="false">Currently building</button>
        <button type="button" class="ptab" data-show="done" aria-pressed="false">Done</button>
      </div>

      <div class="projs" data-t="build">
'''
projects += proj('tethos-platform', 'Tethos Island', '2026, solo', 'A cozy multiplayer island game for Tethos members.',
  "A 3D island in the browser where Tethos's student members fish, catch bugs, fill a museum, study in a café and hang out together, under the real sky and weather of London, Ontario. I designed and built it on my own: the game, the multiplayer server, the backend, the character rig, animation, models and shaders, with a team of Claude Code agents I run. The title screen is live; the island opens to members soon.",
  'Next.js · React · TypeScript · Three.js · React Three Fiber · Colyseus · Supabase · Blender',
  [ext('https://play.tethos.ca', 'Play it'), link('/dashboard/', 'How it works'), ext('https://tethos.ca', 'tethos.ca')],
  img('/media/work/tethos-island/village.webp', 'Tethos Island: the village main street at golden hour', 1440, 860), ' lead', status='building')
projects += proj('wren', 'Wren', '2026, my startup', 'Run your whole nonprofit from one place.',
  "Software for small nonprofits with zero to five staff: their people, donations, grants and website in one place, and you ask Wren in plain words to do the tedious work. Nothing changes without someone approving it. Every organization's records are walled off from every other's in the database itself. I'm building it with a team of Claude Code agents I run. It opens January 1.",
  'TypeScript · Next.js · PostgreSQL · Supabase · Vercel · Trigger.dev · Zeffy',
  [ext('https://withwren.ca', 'withwren.ca')],
  img('/media/work/wren-plans.webp', 'Wren pricing at withwren.ca: Peep, Chirp, Song and Chorus, each with its own sound wave', 1440, 900), status='building')
projects += proj('this-site', 'davidliu.work', '2026, solo', 'This site, and the floating head that talks like me.',
  "An AI version of me floats on every page. It answers in under a second, flies over and points at what it's talking about, pulls from my second brain, and passes messages to my phone. Two models: Jev decides in about 100 ms, DeepSeek V4.1 Flash writes the reply. Everything else is plain HTML, CSS and JavaScript, plus the games and the 3D pieces. I built it solo, with Claude Code.",
  'JavaScript · HTML · CSS · Three.js · Vercel Functions · Supabase · OpenRouter · DeepSeek V4.1 Flash · Jev · Telegram',
  [ext('https://github.com/dahan8473/dahan8473.github.io', 'GitHub')],
  img('/media/work/site/head.webp', 'The floating head on davidliu.work saying hi, with its reply buttons', 1168, 730))
projects += proj('hackthenorth', 'Among Us IRL', 'Hack the North 2026', 'Real-life Among Us on conference badges.',
  "36 hours, team of three. The badges sync peer to peer over an ESP-NOW mesh with no server or phones, and signal strength decides if you're close enough to kill. I wrote the game, the voting and the NFC task minigames. We demoed it again at Socratica's F26 showcase.",
  'C++ · ESP32-C3 · ESP-NOW · PlatformIO',
  [ext('https://github.com/dahan8473/htn-amongus', 'GitHub'), ext('https://devpost.com/software/among-us-lbrwjk', 'Devpost'), ext('https://wygo.world/f26-socratica-eot', 'Socratica')],
  img('/media/work/htn-badges.webp', 'Two Hack the North badges running Among Us', 1000, 750))
projects += proj('tethotchi', 'Tethotchi', '2026, Tethos merch', 'A virtual pet keychain shaped like a tiny CRT TV.',
  "The plan: you feed it, it grows, it visits other Tethotchis over Bluetooth, and it dies if you forget about it. The board and the case are both code: change one layout file and the PCB, the case, the collision check and the factory files all follow. I designed it with a team of Claude Code agents I run. The render is generated from the CAD. I stopped before any units were made.",
  'Python · KiCad · build123d · Zephyr · nRF52832 · Web Bluetooth',
  [ext('https://github.com/dahan8473/tethos-port', 'GitHub')],
  img('/media/work/tethotchi/hero.webp', 'Render of the Tethotchi, a clear CRT TV keychain with a pixel smiley on its screen', 1024, 1024))
projects += proj('biopilot', 'biopilot', '2nd, TELUS AI', 'Drone footage in, crop-health maps out.',
  'YOLOv8 wheat-head detection, per-cell health scores, and heatmaps you can compare run to run. Won $5,000 at TELUS AI at the Edge of Innovation.',
  'React · TypeScript · Vite · FastAPI · YOLOv8 · deck.gl · MapLibre',
  [ext('https://github.com/dahan8473/biopilot', 'GitHub')],
  img('/media/work/biopilot-heatmap.webp', 'A crop-health heatmap over farm fields', 1200, 750))
projects += proj('kunlun', 'Kunlun', '2026', 'A clothing brand built on Chinese mythology.',
  'Traditional Chinese and English run side by side as two voices. I built the bilingual design system and the storefront. Pre-launch.',
  'Next.js · React · Tailwind · Stripe · Supabase · Resend',
  [link('/kunlun/', 'Case study')],
  img('/media/work/kunlun-pieces.webp', 'Two Kunlun pieces in CLO 3D: the Kaiming jacket and the Zhulong zip', 1600, 1000), ' ink')
projects += proj('dejaview', 'deja-view', 'Hackathon, 2026', 'The media you watch in, furniture in a 3D scan of your room out.',
  'It scrapes the media you watch, finds furniture you like, and places it in a virtual 3D scan of your room. Pretty dystopian, I know. Team of four.',
  'Next.js · FastAPI · OpenAI · Gemini · Replicate Trellis · Cloudflare R2',
  [ext('https://github.com/dahan8473/deja-view', 'GitHub')],
  img('/media/work/dejaview-landing.webp', 'deja-view landing page', 1400, 748))
projects += proj('snake', 'snake-and-commits', 'Open source', 'Your contribution graph as a game of Snake.',
  'A GitHub Action with BFS pathfinding and no self-collisions, in one standard-library Python file with zero dependencies.',
  'Python · GitHub Actions · SVG',
  [ext('https://github.com/dahan8473/snake-and-commits', 'GitHub')],
  img('/media/work/snake.svg', 'A contribution graph being eaten by a snake', 880, 192), ' svg')
projects += '      </div>\n      </div>\n\n'

# What the overlay shows when a project is clicked (play/projects.js). points
# are what I built, story is one line of how it went, sim is a demo in
# /play/sim-<name>.js (or 'compare' for a before and after slider).
PROJ_MORE = {
  'tethos-platform': {
    'points': ['Multiplayer on a Colyseus server: 20 updates a second, other players smoothed with a 120 to 300 ms buffer, each player only gets the people within 50 units, and the server checks every move. Shards fill to 30 and cap at 40.',
               'A server-authoritative economy: the server rolls every catch, casts are spaced and checked, and everything that pays out runs in Postgres functions with hourly caps. One fix closed a hole that let players write their own item counts and sell them.',
               'Performance as a feature: merging the ground and cliff pieces cut the world from 697 draw calls to 252, and detail tiers keep a full 40-player shard about 3% costlier than 24.',
               "The sky and weather of real London, Ontario, from Open-Meteo with a NOAA-computed fallback. Everyone sees the same rain.",
               'My own art, built by 128 Blender Python scripts: the character rig with hand-keyed animation and IK foot planting, 12 residents with daily routines, 21 hairstyles, the café and shop interiors, weapons and enemies, and 31 custom shaders for water, sky, grass and faces.',
               'Around it: about 2,400 commits and 2,887 tests, 136 API routes, five tiers of role-based access, and a recruiting dashboard that has processed 240+ applications.'],
    'story': 'The title screen is the real game running behind the menu, at whatever time it is in London, Ontario right now.',
    'shots': [['/media/work/tethos-island/title.webp', 'The title screen over the village at night', 1600, 900],
              ['/media/work/tethos-island/village.webp', 'The village at golden hour', 1440, 860],
              ['/media/work/tethos-island/campfire.webp', 'A campfire on the beach at night', 1440, 860],
              ['/media/work/tethos-island/cafe.webp', 'The café interior with study tables', 1280, 700],
              ['/media/work/tethos-island/multiplayer.webp', 'Players chatting on the island', 1280, 760],
              ['/media/work/tethos-island/water.webp', 'The water shader at the shoreline', 1280, 720],
              ['/media/work/tethos-island/residents.webp', 'The twelve residents on my rig', 1600, 746],
              ['/media/work/tethos-island/hairstyles.webp', 'My 21 hairstyles in the character creator', 1600, 779]],
  },
  'wren': {
    'points': ['One place for a small nonprofit: people, donations, sign-ups, grants and the website, each with lists you can sort, change in bulk and export.',
               'Ask in plain words, like "who hasn\'t renewed?", and Wren answers from your own records. Anything it wants to change waits for a person to approve it.',
               'Multi-tenant on Supabase Postgres: row-level security on every table, and isolation tests that prove one organization can never read another\'s records.',
               'Donations come in through Zeffy, so Wren takes no cut of them. Grant reminders, monthly board reports and spreadsheet imports that organize a messy donor list for you.'],
    'story': 'I run a nonprofit, and I kept seeing small ones pay too much for tools that each do one thing. So I started a company to give them all of it in one place.',
    'shots': [
      {'src': '/media/work/wren-plans.webp', 'thumb': '/media/work/wren-plans-s.webp', 'w': 1440, 'h': 900, 'caption': 'The plans, each with its own sound wave'},
      {'src': '/media/work/wren-home.webp', 'thumb': '/media/work/wren-home-s.webp', 'w': 1400, 'h': 875, 'caption': 'Home for a made-up food bank: what needs you, money in, and Ask Wren'},
      {'src': '/media/work/wren-hero.webp', 'thumb': '/media/work/wren-hero-s.webp', 'w': 1440, 'h': 860, 'caption': 'The sales page at withwren.ca'},
    ],
  },
  'this-site': {
    'points': ["The first versions felt like texting someone slow: you'd send a message, then watch the head sit there for a few seconds while one model read it, decided what to do and wrote the whole reply. So I split the work. Jev, a small decision model, reads every message first, in about 100 ms: troll or not, what they want, which part of the site it's about, who they seem to be and which of my notes to recall. The head acts on that right away, so it points, flies over or makes a face before the reply has a single word.",
               "It also reads while you type. When you stop typing for 0.6 seconds, what you've written goes to the server as a draft and the reply starts writing. Hit Enter on the same text and that reply is already on its way; keep typing and the draft is thrown out. Drafts aren't saved: the server signs each draft reply, and only when you actually send the message does the page hand it back with the signature to be kept. While you type, the head leans in and perks up when you mention something it knows.",
               "The brain doesn't wait for Jev either. It starts on your message at the same moment, and what it writes is held until Jev says it gets to answer. The page warms the function up on load so nobody pays for a cold start, and the long system prompt is cached. The first word lands in under a second.",
               'The reply is DeepSeek V4.1 Flash with reasoning off, streamed. It was the fastest in my tests, the cheapest, and it never made things up. If it fails, the reply retries once on GPT-6.1 Sol.',
               'Stage directions inside the stream, like [[point:projects]], fly the head across the page to point at things as it talks. Between messages, Jev picks its next move from what you are doing.',
               'It knows me from my second brain, the notes I keep in Obsidian, synced in. A nightly job reads the day of chats and proposes facts and better lines; only what I approve in my admin portal reaches it.',
               'The inbox goes straight to my Telegram, and my reply lands back in your thread. Under it: GitHub Pages, Vercel functions, Supabase, a monthly spend cap, and slurs and filler words caught mid-stream.'],
    'story': 'The pages stay static and fast; the head only costs money when someone talks to it.',
    'shots': [
      {'src': '/media/work/site/home.webp', 'thumb': '/media/work/site/home-s.webp', 'w': 1600, 'h': 956, 'caption': 'The head greeting a visitor on the home page'},
      {'src': '/media/work/site/brain.webp', 'thumb': '/media/work/site/brain-s.webp', 'w': 1600, 'h': 956, 'caption': 'The second brain it thinks with, from my Obsidian vault'},
      {'src': '/media/work/site/messages.webp', 'thumb': '/media/work/site/messages-s.webp', 'w': 1600, 'h': 956, 'caption': 'Messages: straight to my phone over Telegram'},
      {'src': '/media/work/site/corner.webp', 'thumb': '/media/work/site/corner-s.webp', 'w': 1600, 'h': 956, 'caption': "The head, when it thinks nobody's watching"},
    ],
  },
  'hackthenorth': {
    'points': ['The game for real-life Among Us on conference badges: role dealing, the kill, report and meeting state machine, on-badge voting, and NFC tasks with motion minigames',
               "No server, router or phones: game state syncs peer to peer over an ESP-NOW mesh, and signal strength decides if you're close enough to kill"],
    'story': '36 hours, team of three. The first prototype in Lua ran the badge out of memory, and the stock firmware rebooted whenever the radio turned on, so we flashed our own.',
    'sim': 'amongus',
    # Photos first, then the demo on a button (play/projects.js).
    'shots': [
      {'src': '/media/work/amongus/team.webp', 'thumb': '/media/work/amongus/team-s.webp', 'w': 1600, 'h': 1067, 'caption': 'The team at the Hack the North letters, badges in hand'},
      {'src': '/media/work/amongus/team-bite.webp', 'thumb': '/media/work/amongus/team-bite-s.webp', 'w': 1600, 'h': 1067, 'caption': 'Biting the badges like medals'},
      {'src': '/media/work/amongus/selfie.webp', 'thumb': '/media/work/amongus/selfie-s.webp', 'w': 1200, 'h': 1600, 'caption': 'Us with the badges'},
      {'src': '/media/work/amongus/3am.webp', 'thumb': '/media/work/amongus/3am-s.webp', 'w': 1200, 'h': 1600, 'caption': '3am, two teammates asleep on the table'},
      {'video': '/media/work/amongus/range-test.mp4', 'poster': '/media/work/amongus/range-test-s.webp', 'w': 720, 'h': 1280, 'caption': 'A teammate testing how far the mesh reaches'},
      {'src': '/media/work/htn-badges.webp', 'w': 1000, 'h': 750, 'caption': 'Two badges running the game'},
    ],
    'demo': 'See it work', 'demo_note': 'Six badges, one mesh, no server. Runs right here.',
  },
  'tethotchi': {
    'points': ['A 4-layer, 48.4 x 38.4 mm board and a 52 x 42 mm case, both generated from two Python files. Change the layout and the PCB, the case, the collision check and the JLCPCB factory files all follow.',
               'A u-blox ANNA-B112 (nRF52832) for Bluetooth, a 1.7 inch 128x64 screen, four side buttons, a buzzer, and a CR2477 coin cell behind a twist-lock cap, aiming for 6 to 12 months on one.',
               'Routed with Freerouting and DRC clean, with gerbers, BOM and placement files ready to order. About $19 to $23 a unit at 100.',
               'Next: the firmware on Zephyr (the pet loop, visits between pets, sync and updates from a web page over Web Bluetooth). It is an early scaffold for now.'],
    'story': 'Tethos merch you have to keep alive. The first run is five, with numbered backs, from 1/5 to 5/5.',
    'shots': [
      {'src': '/media/work/tethotchi/hero.webp', 'thumb': '/media/work/tethotchi/hero-s.webp', 'w': 1024, 'h': 1024, 'caption': 'Render generated from the CAD (GPT Image 2). No real units were made.'},
      {'src': '/media/work/tethotchi/pcb-top.webp', 'thumb': '/media/work/tethotchi/pcb-top-s.webp', 'w': 1400, 'h': 1129, 'caption': 'The screen side of the board, with its art'},
      {'src': '/media/work/tethotchi/pcb-bottom.webp', 'thumb': '/media/work/tethotchi/pcb-bottom-s.webp', 'w': 1400, 'h': 1129, 'caption': 'The battery side: the Bluetooth module, the coin cell and the rest'},
      {'src': '/media/work/tethotchi/case.webp', 'thumb': '/media/work/tethotchi/case-s.webp', 'w': 1800, 'h': 615, 'caption': 'The case assembled, exploded, and cut through the battery'},
      {'src': '/media/work/tethotchi/cad.webp', 'thumb': '/media/work/tethotchi/cad-s.webp', 'w': 1800, 'h': 615, 'caption': 'The CAD from the front, back and side'},
      {'src': '/media/work/tethotchi/backs.webp', 'thumb': '/media/work/tethotchi/backs-s.webp', 'w': 1600, 'h': 729, 'caption': 'Numbered backs, planned for a first run of five'},
    ],
  },
  'biopilot': {
    'points': ['YOLOv8 wheat-head detection on drone footage', 'Per-cell crop-health scores', 'Heatmaps you can compare run to run, on a deck.gl and MapLibre map'],
    'sim': 'compare', 'sim_note': 'Drag to compare: drone footage in, crop-health map out.',
    'compare': ['/media/work/biopilot-drone.webp', '/media/work/biopilot-heatmap.webp', 1200, 750],
  },
  'kunlun': {
    'points': ['A bilingual design system where Traditional Chinese and English run side by side as two voices', 'The storefront: Next.js, Stripe checkout, Supabase, Resend emails'],
    'story': 'Kunlun is the axis mountain of Chinese myth, and each drop is a step up it. Pre-launch.',
  },
  'dejaview': {
    'points': ['Scrapes the media you watch and works out the furniture you would like', 'Generates it in 3D and places it in a virtual scan of your room'],
    'story': 'Pretty dystopian, I know. Team of four.',
  },
  'snake': {
    'points': ['A GitHub Action that turns your contribution graph into a game of Snake', 'BFS pathfinding with no self-collisions', 'One standard-library Python file, zero dependencies'],
    'sim': 'snake', 'sim_note': 'The same idea, live: BFS to the nearest commit, never into itself.',
  },
}


def more(t, name, line, stack, links, meta=''):
    attrs = f' data-t="{t}"' if t else ''
    return f'          <li class="row"{attrs}><span class="p">{name}</span><span class="s">{line}<span class="stack">{stack}</span></span><span class="m">{"".join(links)}</span></li>\n'


# Everything I've built, newest first. Rows that went somewhere get their
# colour; the rest stay quiet, and the list fades out so it reads as long.
INDEX = [
  (2026, 'wren', 'Wren', 'My startup: a small nonprofit, run from one place', '#wren'),
  (2026, 'tethos-platform', 'Tethos Island', 'A multiplayer browser game for Tethos members', '#tethos-platform'),
  (2026, 'hackthenorth', 'Among Us IRL', 'Real-life Among Us on Hack the North badges', '#hackthenorth'),
  (2026, 'this-site', 'davidliu.work', 'This site, and the head that talks like me', '#this-site'),
  (2026, 'biopilot', 'biopilot', 'Drone footage in, crop-health maps out', '#biopilot'),
  (2026, 'tethotchi', 'Tethotchi', 'A virtual pet keychain, board and case as code', '#tethotchi'),
  (2026, 'kunlun', 'Kunlun', 'A clothing brand built on Chinese mythology', '#kunlun'),
  (2026, 'snake', 'snake-and-commits', 'Your contribution graph as a game of Snake', '#snake'),
  (2026, 'dejaview', 'deja-view', 'The media you watch in, furniture in your room out', '#dejaview'),
  (2026, 'rag-card', 'RAG service', "Cited answers from Tethos's Drive and Notion", '/rag/'),
  (2026, None, 'clawdash', 'Terminal mission control for my always-on AI agent', 'https://github.com/dahan8473/clawdash'),
  (2026, None, 'Merger arbitrage predictor', 'Course project: will an announced takeover close?', 'https://github.com/dahan8473/CS3346-MergerArbitrageDealPredictor'),
  (2026, None, '3D globe', 'A point-sampled Earth in React Three Fiber, exported as a model', 'https://github.com/dahan8473/3d-globe-demo'),
  (2024, 'wec', 'WEC 2024', 'Our Western Engineering Competition entry, in Unity', 'https://github.com/dahan8473/WEC_24'),
  (2024, 'ur5', 'UR5 motion library', 'Six programs for a robot arm, from my Modern Engineering internship', 'https://github.com/dahan8473/ModernEngineering_UR'),
  (2024, None, 'Unity Pot', 'An RPG about cooking the ultimate hotpot across the Three Kingdoms', 'https://github.com/dahan8473/UnityRPG-UnityPot'),
  (2024, None, 'Game recommender', 'A database-backed web app that recommends games', 'https://github.com/dahan8473/Database_GameRecommender'),
  (2024, None, 'Wordle clone', 'Wordle, rebuilt', 'https://github.com/dahan8473/WordleClone'),
  (2024, None, 'Stock predictor', 'An LSTM on Yahoo Finance prices', 'https://github.com/dahan8473/AIStockMarketPredictor'),
  (2022, None, 'Zephyr', "Flight and ground-station code for ESA's 2022 CanSat competition", 'https://github.com/dahan8473/Zephyr'),
]


def index_row(year, t, name, line, href):
    kinds = [k for k, _ in NOTABLE.get(t, [])]
    cls = 'ix' + (f' hot tier-{kinds[0]}' if kinds else '')
    attrs = f' data-t="{t}"' if t else ''
    nm = f'<a href="{href}"' + (' class="out"' if href and href.startswith('http') else '') + f'>{name}</a>' if href else name
    chips = f'<span class="ix-tags">{tags(t)}</span>' if kinds else ''
    return f'          <li class="{cls}"{attrs}><span class="ix-y">{year}</span><span class="ix-n">{nm}</span><span class="ix-l">{line}</span>{chips}</li>\n'


projects += f'''      <section class="more-projs pindex" aria-labelledby="more-h">
        <div class="pindex-head">
          <h2 id="more-h">Everything I've built</h2>
          {tier_key()}
        </div>
        <div class="ix-body">
        <ol class="ix-list" data-n="{len(INDEX)}">
'''
projects += ''.join(index_row(*r) for r in INDEX)
projects += f'''        </ol>
        <button type="button" class="ix-more" hidden>Show all {len(INDEX)}</button>
        </div>
      </section>
'''
proj_data = {t: {**PROJ_BASE[t], **PROJ_MORE.get(t, {}), **({'award': [{'k': k, 't': x} for k, x in NOTABLE[t]]} if t in NOTABLE else {})} for t in PROJ_BASE}
projects += '      <script type="application/json" id="proj-data">' + json.dumps(proj_data, ensure_ascii=False).replace('</', '<\\/') + '</script>\n'
projects += f'      <div data-play="projects" data-v="{V_PIECE}" hidden></div>\n'
write('projects/index.html', page('/projects/', 'Projects', 'What David Liu has built, with the stack and the code: Tethos Island, davidliu.work and its AI head, Among Us IRL, Tethotchi and more.', projects, 'projects', cls='projects', ))

# ---- Quick: the 30-second version, for recruiters -----------------------------
# After Mat Burbano's portfolio: speak to the reader, give the busy one a
# short path, number the stops so the eye walks down the page, and colour
# what went somewhere.

def qrow(a, b, c='', extra=''):
    return f'          <li class="q-row"><span class="q-a">{a}</span><span class="q-b">{b}</span><span class="q-c">{c}</span>{extra}</li>\n'


def qstep(n, title, rows):
    return f'''      <section class="q-step" aria-labelledby="q{n}">
        <h2 id="q{n}">{title}</h2>
        <ul class="q-rows">
{''.join(rows)}        </ul>
      </section>
'''


quick = '''      <header class="q-top">
        <h1 class="q-say">I know you're busy, so here's me in thirty seconds.</h1>
        <p class="q-if"><a class="ln" href="/">If you have more time, the whole site &#8594;</a></p>
      </header>
'''
quick += qstep(1, 'Who I am', [
  qrow('Now', 'Fourth-year Software Engineering at Western', 'Graduating April 2028'),
  qrow('Looking for', '<b>A software engineering internship, Summer 2027</b>'),
])
quick += qstep(2, "Where I've worked", [
  qrow('J.D. Power', 'Software engineering intern, 16 months', 'Java, Spring Boot and Go services behind Build &amp; Price for five Stellantis brands. Fixed 2,000+ security findings across 80+ repos.'),
  qrow('Tethos', 'Founder and president', '100+ student developers and 150+ members across Western and UBC. 20+ free projects for nonprofits, $500,000+ saved.'),
])
quick += qstep(3, "What I've built", [
  qrow('<a href="/projects/#tethos-platform">Tethos Island</a>', 'A multiplayer 3D island in the browser, built solo', 'Game, multiplayer server, backend, art and shaders'),
  qrow('<a href="/projects/#wren">Wren</a>', 'My startup: software that runs a small nonprofit from one place', 'Opens January 1'),
  qrow('<a href="/projects/#hackthenorth">Among Us IRL</a>', 'Real-life Among Us on conference badges, over a peer-to-peer mesh', '', f'<span class="q-tags">{tags("hackthenorth")}</span>'),
])
quick += qstep(4, 'What went somewhere', [
  qrow(tag('won', '1st'), 'Hack the North 2026', 'Best Use of Solana and Badge Hack, $2,500'),
  qrow(tag('placed', '2nd'), 'TELUS AI at the Edge of Innovation', 'For biopilot, $5,000'),
  qrow(tag('placed', 'Top 5'), 'UofTHacks', 'Finalist'),
  qrow(tag('placed', 'Finalist'), 'Western Engineering Competition', '2024'),
  qrow(tag('demoed', 'Demoed'), "Socratica's F26 showcase", 'Among Us IRL'),
])
quick += qstep(5, 'Reach me', [
  '          <li class="q-reach"><a class="ln" href="/resume-swe.pdf">Resume (PDF)</a><a class="ln" href="/messages/">Message me</a><a class="ln out" href="https://www.linkedin.com/in/davidmakesmoves">LinkedIn</a><a class="ln out" href="https://github.com/dahan8473">GitHub</a></li>\n',
])
SOUL_SEC = '      <section class="hp-sec" id="soul" data-t="soul" aria-labelledby="soul-h">\n        <h2 id="soul-h">Soul</h2>\n        <div class="hp-body">\n        <ol class="hp-list">\n          <li><div class="hp-row"><span class="hp-y">2026</span><span class="hp-w"><span class="hp-n">Hack Western</span><span class="hp-l">Mentor</span></span><span class="hp-r">Nov 2026</span></div></li>\n          <li><a class="hp-row" href="/soul/#commonground"><span class="hp-y">2026</span><span class="hp-w"><span class="hp-n">Common Ground</span><span class="hp-l">Made sandwiches for people experiencing homelessness, with Tethos</span></span><span class="hp-r">Nov 2026</span></a></li>\n          <li><a class="hp-row" href="/soul/#certificates"><span class="hp-y">2025</span><span class="hp-w"><span class="hp-n">Web Summit</span><span class="hp-l">Volunteer, two years running</span></span><span class="hp-r">2025, 2026</span></a></li>\n          <li><div class="hp-row"><span class="hp-y">2025</span><span class="hp-w"><span class="hp-n">Ignition Hacks</span><span class="hp-l">Judge</span></span><span class="hp-r">Aug 2025</span></div></li>\n          <li><div class="hp-row"><span class="hp-y">2023</span><span class="hp-w"><span class="hp-n">Western Founders Network</span><span class="hp-l">Vice President of Education, before that Director of Education</span></span><span class="hp-r">9 months</span></div></li>\n          <li><div class="hp-row"><span class="hp-y">2022</span><span class="hp-w"><span class="hp-n">Western Engineering Satellite Team</span><span class="hp-l">Command and Data Handling Developer, cFS and C</span></span><span class="hp-r">1 year</span></div></li>\n          <li><div class="hp-row"><span class="hp-y">2020</span><span class="hp-w"><span class="hp-n">Sunshine Band Club</span><span class="hp-l">Founder</span></span><span class="hp-r">3 years</span></div></li>\n        </ol>\n        <p class="hp-more"><a class="ln" href="/soul/">Photos from Common Ground &#8594;</a></p>\n        </div>\n      </section>\n\n'
# ---- Soul: volunteering ------------------------------------------------------
soul = ('      <h1 class="sr-only">Soul</h1>\n'
        '      <section class="hp-sec" id="commonground" data-t="soul" aria-labelledby="cg-h">\n'
        '        <h2 id="cg-h">Common Ground</h2>\n'
        '        <div class="hp-body soul-body">\n'
        '          <p class="soul-say">In November 2026 a group of us from Tethos spent a Sunday morning making sandwiches in a kitchen, packing them into bins, and handing them out with Common Ground to people experiencing homelessness in London.</p>\n'
        '          <div class="soul-shots">\n'
        '            <img src="/media/soul/commonground-sandwiches.webp" alt="Bins full of wrapped sandwiches on a kitchen floor" width="1600" height="1067" loading="lazy">\n'
        '            <img src="/media/soul/commonground-team.webp" alt="About twenty Tethos members in navy hoodies in a kitchen behind bins of sandwiches" width="1600" height="1067" loading="lazy">\n'
        '            <img src="/media/soul/commonground-handing-out.webp" alt="Tethos members beside a Common Ground volunteer handing sandwiches out of a bin in a parking lot" width="1600" height="1067" loading="lazy">\n'
        '          </div>\n'
        '          <p class="hp-more"><a class="ln out" href="https://www.instagram.com/p/DgBILT1yeDi/">Watch the reel</a></p>\n'
        '        </div>\n'
        '      </section>\n\n'
        + SOUL_SEC.replace('id="soul"', 'id="volunteering"').replace('>Soul</h2>', '>Volunteering</h2>').replace('soul-h', 'vol-h').split('        <p class="hp-more">')[0] + '        </div>\n      </section>\n'
        + '\n      <section class="hp-sec" id="certificates" data-t="soul" aria-labelledby="cert-h">\n'
        '        <h2 id="cert-h">Certificates</h2>\n'
        '        <div class="hp-body soul-body">\n'
        '          <div class="soul-certs">\n'
        '            <a class="soul-cert" href="/media/soul/websummit-2025-certificate.webp"><img src="/media/soul/websummit-2025-certificate.webp" alt="Web Summit Vancouver 2025 certificate of appreciation for volunteering, presented to David Liu" width="849" height="1200" loading="lazy"><span class="hp-n">Web Summit Vancouver 2025</span><span class="hp-l">May 27 to 30</span></a>\n'
        '            <a class="soul-cert" href="/media/soul/websummit-2026-certificate.webp"><img src="/media/soul/websummit-2026-certificate.webp" alt="Web Summit Vancouver 2026 certificate of appreciation for volunteering, presented to David Liu" width="849" height="1200" loading="lazy"><span class="hp-n">Web Summit Vancouver 2026</span><span class="hp-l">May 11 to 14</span></a>\n'
        '          </div>\n'
        '        </div>\n'
        '      </section>\n')
write('soul/index.html', page('/soul/', 'Soul', 'Where David Liu volunteers: Common Ground sandwiches with Tethos, mentoring at Hack Western, Web Summit, judging Ignition Hacks, Western Founders Network and more.', soul, '', cls='home soul'))

write('quick/index.html', page('/quick/', 'The 30-second version', 'David Liu in thirty seconds: fourth-year Software Engineering at Western, 16 months at J.D. Power, founder of Tethos, looking for a Summer 2027 SWE internship.', quick, '', cls='quick'))


# ---- Hobbies ------------------------------------------------------------------

# Grouped: the ones with something to show get a row and a line, the rest a
# link under their group. Every hobby has its own page either way.
GROUPS = [
  ('Body', [
    ('hiking', 'Hiking', 'Panorama Ridge, Lindeman Lake, Gros Morne, Lushan, and eight more.', '/media/hikes/panorama-ridge/07-s.webp'),
    ('badminton', 'Badminton', 'My main sport all through high school. Doubles.', None),
    ('muay-thai', 'Muay Thai', 'I train, and coach the beginner class.', None),
  ], [('climbing', 'Rock climbing'), ('swimming', 'Swimming'), ('cycling', 'Cycling'), ('speed-skating', 'Speed skating')]),
  ('Mind', [
    ('travel', 'Travel', 'China, Korea, Europe, the US, and Canada coast to coast.', None),
    ('fashion', 'Fashion', 'Kunlun, my clothing brand built on Chinese mythology. Dropping soon.', None),
    ('lumosity', 'Lumosity', 'Every morning, religiously. Play my three favourites and try to beat me.', None),
  ], [('chess', 'Chess'), ('video', 'Video production')]),
  ('Soul', [
    ('guitar', 'Classical guitar', 'Competed nationally, played Carnegie Hall. Four recordings.', None),
    ('photography', 'Photography', 'Fujifilm X-T200 and Sony A7R II.', None),
    ('watercolor', 'Watercolor', 'A koi pond in watercolor. Tilt the paper.', None),
  ], [('volunteering', 'Volunteering'), ('meowmeow', 'Meowmeow')]),
]
# The small hobbies: hovering one shows a picture, when there is one, and a
# line. (src or None, line) The pictures load the
# first time a card opens (data-src, site.js), not with the page.
# src is one picture, a list (a slideshow), or {'video': mp4, 'poster': img}.
TIPS = {
  'climbing': (None, "I boulder with my friends. I'm not very good at it tho, maybe one day I can finally climb a V4."),
  'swimming': (None, "One of the sports my parents forced on me. I'm a registered lifeguard."),
  'cycling': ('/media/cycling/me-and-the-bike-s.webp', "I have a really cool track bike. I drove over 2 hours to pick it up from a Facebook Marketplace seller, and I've ridden it every day since."),
  'speed-skating': (None, "My main sport growing up. 1st at BC provincials in my youth group, in the 100m, 200m, 400m and 1000m."),
  'chess': ('/media/chess/with-friends.webp', '<b class="tip-stat"><a href="https://www.chess.com/member/davidl8473" target="_blank" rel="noopener">1727 rapid on chess.com</a></b>2nd at BC provincials in my youth group. I still play for fun with friends.'),
  'video': ({'video': '/media/video/reels-teaser.mp4', 'poster': '/media/video/reels-teaser.webp'}, "Reels I make for Tethos."),
  'volunteering': ('/media/soul/commonground-team.webp', "Making sandwiches with Common Ground, mentoring at Hack Western, and two years at Web Summit."),
  'meowmeow': (['/media/life/meowmeow-sleep.webp', '/media/life/meowmeow-belly.webp', '/media/life/meowmeow-stairs.webp'], "My cat. She's always chudding around. Here she comes."),
}
CYCLING = [
  "I only recently got into cycling. It started with a $20 bike from Facebook Marketplace, because transit in London, Ontario is just too horrible. The bus takes 40 minutes, and it's always 20 minutes late.",
  'Since getting that $20 bike I became obsessed. Then, doomscrolling Marketplace again, I saw a really nice bike. Like, reaalllyy nice. The only problem: it was in Detroit, a 2-hour drive away.',
  "I kept thinking about it for a week. After trying to lowball the guy and going back and forth, I locked in the offer, rented a car and drove over to buy it. It's one of the best decisions I've made. That bike is so fun to ride, and I've been biking to school every day and going on long rides ever since.",
]
# A click on a small hobby opens this over the page: pictures, text (the hover
# card's line unless it has more to say), and a link for what needs a page.
CAT = [('/media/life/meowmeow-sleep.webp', 'Meowmeow, a black cat, asleep in a beanbag'), ('/media/life/meowmeow-belly.webp', 'Meowmeow on her back with her paws in the air'), ('/media/life/meowmeow-stairs.webp', 'Meowmeow stretched out on the floor by the stairs')]
POPS = {
  'climbing': {'go': 'Climb with me'},
  'cycling': {'pics': [('/media/cycling/me-and-the-bike.webp', 'David standing with his matte black track bike at night, outside Alumni Hall at Western')], 'text': CYCLING, 'go': 'See it in 3D'},
  'chess': {'pics': [('/media/chess/with-friends.webp', 'A friend thinking over a wooden chess board'), ('/media/chess/outside.webp', "An outdoor game on a green roll-up board, seen from David's side")], 'text': ['2nd at BC provincials in my youth group. I still play for fun with friends, and I\'m <a class="ln" href="https://www.chess.com/member/davidl8473" target="_blank" rel="noopener">1727 rapid on chess.com</a>.'], 'go': 'Play me'},
  'video': {'go': 'Watch the reels'},
  'volunteering': {'pics': [('/media/soul/commonground-team.webp', 'About twenty Tethos members in navy hoodies in a kitchen behind bins of sandwiches'), ('/media/soul/commonground-sandwiches.webp', 'Bins full of wrapped sandwiches on a kitchen floor'), ('/media/soul/commonground-handing-out.webp', 'Tethos members beside a Common Ground volunteer handing sandwiches out of a bin in a parking lot')], 'lead': True,
    'text': ['In November a group of us from Tethos made sandwiches and handed them out with Common Ground to people experiencing homelessness in London.', 'I also mentored at Hack Western, judged Ignition Hacks and volunteered at Web Summit two years running.'], 'go': 'See all of it'},
  'meowmeow': {'pics': CAT, 'text': ["My cat. She's always chudding around."]},
}
# No page at all, just the hover card and the pop-up. The rest keep their pages (the head
# and the previous / next links still go there).
NOPAGE = {'swimming', 'speed-skating'}
# Its page isn't a hobby page.
PAGE_AT = {'volunteering': '/soul/'}
# Page order, for previous and next.
HOBBIES = [h[:2] for _, rows, more in GROUPS for h in rows + more if h[0] not in NOPAGE and h[0] not in PAGE_AT]
DT = {'muay-thai': 'muaythai'}

hob = '''      <header class="doc-head">
        <div>
          <h1>Hobbies</h1>
          <p class="hint">Not everything is work. This part is for friends, and for recruiters who made it this far.</p>
        </div>
      </header>

      <div class="hobs" data-t="life">
'''
# Each group is one row: its name and the small hobbies in the margin, three
# pictures beside them. 'photo' fills the card, 'cut' is a cutout on grey.
PICS = {
  'hiking': ('/media/hikes/panorama-ridge/07-s.webp', 'photo', 'The trail up to Panorama Ridge'),
  'badminton': ('/media/tiles/badminton-s.webp', 'photo', 'Me jumping for a smash'),
  'muay-thai': ('/media/muaythai/gloves-s.webp', 'photo', 'Me and a training partner in gloves'),
  'travel': ('/media/hikes/eze/02-s.webp', 'photo', 'Èze over the Mediterranean'),
  'fashion': ('/media/fashion/kaiming.webp', 'photo', 'The Kaiming jacket, a render from CLO 3D'),
  'meowmeow': ('/media/life/meowmeow-sleep.webp', 'photo', 'Meowmeow asleep in a beanbag'),
  'guitar': ('/media/tiles/guitar.webp', 'cut', 'A classical guitar'),
  'photography': ('/media/photos/low-angle-field-s.webp', 'photo', 'Two friends in a field, shot from the grass against a blue sky'),
  'lumosity': ('/media/tiles/lumosity.svg', 'cut', 'A Pinball Recall board'),
  'watercolor': ('/media/watercolor/koi-pond-s.webp', 'photo', 'A koi pond in watercolor'),
}
pops = ''
for label, rows, more in GROUPS:
    def also(slug, name):
        src, line = TIPS[slug]
        page_url = PAGE_AT.get(slug, f'/hobbies/{slug}/')
        if isinstance(src, dict):
            pic = f'<video class="tip-video" data-src="{src["video"]}" data-poster="{src["poster"]}" muted loop playsinline preload="none"></video>'
        elif isinstance(src, list):
            pic = '<span class="tip-slides">' + ''.join(f'<img data-src="{s}" alt="" decoding="async" style="--i:{i}">' for i, s in enumerate(src)) + '</span>'
        else:
            pic = f'<img data-src="{src}" alt="" decoding="async">' if src else ''
        # Both open the pop-up. With a page it's a link, for a new tab.
        mini = (f'<button class="hob-mini" type="button" data-pop="{slug}">{name}</button>' if slug in NOPAGE
                else f'<a class="hob-mini" href="{page_url}" data-pop="{slug}">{name}</a>')
        return f'<span class="hob-tip" data-t="{slug}">{mini}<span class="hob-tip-card" role="tooltip">{pic}<span>{line}</span></span></span>'
    def pop(slug, name):
        o = POPS.get(slug, {})
        src, line = TIPS[slug]
        page_url = PAGE_AT.get(slug, f'/hobbies/{slug}/')
        media = ''
        if slug == 'video':
            media = f'<video class="pop-clip" src="{src["video"]}" poster="{src["poster"]}" muted loop playsinline preload="none"></video>'
        elif o.get('pics'):
            media = f'<div class="pop-pics {"lead" if o.get("lead") else "n" + str(len(o["pics"]))}">' + ''.join(f'<img src="{s}" alt="{a}" loading="lazy" decoding="async">' for s, a in o['pics']) + '</div>'
        text = ''.join(f'<p>{t}</p>' for t in o.get('text', [line]))
        go = f'<p><a class="ln" href="{page_url}">{o["go"]}</a></p>' if o.get('go') else ''
        return (f'        <dialog class="hob-pop{"" if media else " short"}" id="pop-{slug}" aria-labelledby="pop-{slug}-h"><div class="pop-in">'
                f'<header><h2 id="pop-{slug}-h">{name}</h2><button class="pop-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>'
                f'{media}<div class="pop-text">{text}{go}</div></div></dialog>\n')
    links = ''.join(also(slug, name) for slug, name in more)
    pops += ''.join(pop(slug, name) for slug, name in more)
    hob += f'        <section class="hob-group">\n          <header class="hob-gh"><h2>{label}</h2><div class="hob-more"><span class="hob-also">Also</span>{links}</div></header>\n          <div class="hob-cards">\n'
    for slug, name, _, photo in rows:
        src, kind, alt = PICS[slug]
        at = ' style="--at: 50% 12%"' if slug == 'fashion' else ''  # keep the collar in frame
        hob += f'            <a class="hob-card" href="/hobbies/{slug}/" data-t="{DT.get(slug, slug)}"><span class="hob-pic {kind}"><img src="{src}" alt="{alt}"{at} loading="lazy" decoding="async"></span><span class="hob-name">{name}</span></a>\n'
    hob += '          </div>\n        </section>\n'
hob += '      </div>\n' + pops
write('hobbies/index.html', page('/hobbies/', 'Hobbies', 'What David Liu does outside of work: his cat, travel, classical guitar, photography, fashion, Muay Thai, rock climbing and more.', hob, 'hobbies', cls='hobbies'))


def hobby(slug, name, tagline, sections, shot='', kind='Hobby', after=''):
    i = [h[0] for h in HOBBIES].index(slug)
    prev_h, next_h = HOBBIES[i - 1], HOBBIES[(i + 1) % len(HOBBIES)]
    secs = ''
    for label, entries, t in sections:
        attrs = f' data-t="{t}"' if t else ''
        secs += f'      <section class="section"{attrs}>\n        <h2 class="label">{label}</h2>\n        <div class="entries">\n'
        for head, desc in entries:
            secs += f'          <article class="entry">\n            <div class="role"><p class="org">{head}</p></div>\n            <div class="desc">{desc}</div>\n          </article>\n'
        secs += '        </div>\n      </section>\n\n'
    body = f'''      <header class="header" data-t="{DT.get(slug, slug)}">
        <div class="identity">
          <h1 class="name">{name}</h1>{f'{chr(10)}          <p class="title">{kind}</p>' if kind != 'Hobby' else ''}
        </div>
        <p class="tagline">{tagline}</p>
      </header>
{shot}
{secs}{after}      <nav class="next" aria-label="More hobbies">
        <a href="/hobbies/{prev_h[0]}/"><span>Previous</span>{prev_h[1]}</a>
        <a class="to-next" href="/hobbies/{next_h[0]}/"><span>Next</span>{next_h[1]}</a>
      </nav>
'''
    # A tagline can run to several paragraphs; the description is the first one.
    desc = re.sub(r'<[^>]+>', '', tagline.split('</p>')[0]).replace('"', '&quot;')
    write(f'hobbies/{slug}/index.html', page(f'/hobbies/{slug}/', name, f'{name}, one of David Liu\'s hobbies. {desc}', body, 'hobbies', cls='case', back=('/hobbies/', 'Hobbies')))


# A Play button that's always on a game page, floating on the side (site.js).
def PLAY_NOW(id, label):
  # The real thing to click, like the gloves on Muay Thai: media/play/<id>.webp.
  return f'      <button class="play-now" type="button" data-play-now="{id}"><img src="/media/play/{id}.webp" alt="" width="112" height="120"><span>{label}</span></button>\n'


def piece(kind, name, note, cls='', src=''):
    # A container site.js fills with /play/<name>.js or /3d/<name>.js. The note
    # shows until it loads (and if it can't).
    attr = 'data-play' if kind == 'play' else 'data-3d'
    box = 'play' if kind == 'play' else 'stage3d'
    data = f' data-src="{src}"' if src else ''
    classes = f'{box} {cls}'.strip()
    return f'      <div class="{classes}" {attr}="{name}" data-v="{V_PIECE}"{data}><p class="piece-note">{note}</p></div>\n'


hobby('meowmeow', 'Meowmeow', "My cat. She's always chudding around.", [
], shot='''      <div class="cats big">
        <img src="/media/life/meowmeow-sleep.webp" alt="Meowmeow, a black cat, asleep in a beanbag" width="750" height="1000">
        <img src="/media/life/meowmeow-belly.webp" alt="Meowmeow on her back with her paws in the air" width="750" height="1000">
        <img src="/media/life/meowmeow-stairs.webp" alt="Meowmeow stretched out on the floor by the stairs" width="750" height="1000">
      </div>
''' + PLAY_NOW('cat', 'Call her'), kind='The cat')
hobby('guitar', 'Classical guitar', "I've competed nationally and played Carnegie Hall. These are recordings of me playing.", [
], shot='''      <section class="recordings" data-t="guitar" aria-label="Recordings">
        <div class="tracks hero" id="guitar-tracks"></div>
      </section>
      <p class="bring-again" data-later="guitar" data-v="{V_PIECE}" hidden><button type="button" class="ln" data-bring="guitar">Play the guitar</button></p>
'''.replace('{V_PIECE}', str(V_PIECE)) + PLAY_NOW('guitar', 'Play it'))
hobby('muay-thai', 'Muay Thai', "I started training Muay Thai in 2024, because a friend dragged me to our local gym. I was super intimidated. I was scared of fighting, and of what the people there might be like."
      '</p>\n        <p class="tagline">But by the first week I was addicted. I think a lot of that comes from my love for chess and puzzle games: Muay Thai is like a physical version of them. My Instagram feed turned into Muay Thai highlights, and I bought a bag on Facebook Marketplace and hung it up in my backyard to train in the mornings.'
      "</p>\n        <p class=\"tagline\">If you've never tried something like this, give it a shot. It might reveal more about yourself than you think!", [
], shot=piece('play', 'gallery', 'Digging out photos rn.', src='/hobbies/muay-thai/photos.json') + piece('play', 'muaythai', 'Loading the ring...', 'pitched') + '      <button class="spar-glove" type="button" data-spar aria-label="Spar with the head"><img src="/media/muaythai/gloves-btn.webp" alt="" width="112" height="120"><span>Spar</span></button>\n')
hobby('climbing', 'Rock climbing', "I boulder. I'm not very good, I can only do a V3 right now. Climb this page with me if you want.", [
], shot=piece('play', 'climbing', 'Loading the wall...') + PLAY_NOW('climb', 'Climb'))
hobby('badminton', 'Badminton', "Badminton was my main sport all through high school!"
      '</p>\n        <p class="tagline">My school had a very competitive team, and I played doubles at regional and provincial school competitions. Over the years I\'ve hoarded various expensive rackets. These four are my favourites.'
      '</p>\n        <p class="tagline">Click one for a closer look, and give me a rally!', [
], shot=piece('3d', 'racket', 'Loading the rackets...'))
hobby('cycling', 'Cycling', '</p>\n        <p class="tagline">'.join(CYCLING), [
], shot='''      <figure class="case-shot natural">
        <img src="/media/cycling/me-and-the-bike.webp" alt="David standing with his matte black track bike at night, outside Alumni Hall at Western" width="1500" height="1265">
        <figcaption>Outside Alumni Hall at Western</figcaption>
      </figure>
''' + piece('play', 'gallery', 'Digging out photos rn.', src='/hobbies/cycling/photos.json') + piece('3d', 'bike', 'Loading the bike...'))
hobby('hiking', 'Hiking', "Thirteen hikes, newest first. Hover one for the trail's numbers and what my phone recorded that day.", [
], shot=piece('play', 'hikes', 'Loading the hikes...', src='/hobbies/hiking/hikes.json'))
hobby('chess', 'Chess', "I played competitively all through elementary school and placed 2nd at BC provincials, then guitar took over. I still play online and do puzzles. Play a game against the head if you want.", [
], shot=piece('play', 'gallery', 'Digging out photos rn.', src='/hobbies/chess/photos.json'), after=piece('play', 'chess', 'Setting up the board...') + PLAY_NOW('chess', 'Play me'))
hobby('video', 'Video production', 'Things I made, mostly reels for Tethos.', [], shot=piece('play', 'videos', 'Digging out videos rn.', src='/hobbies/video/videos.json'))
hobby('lumosity', 'Lumosity', "I love brain teasers. The first thing I do every morning, religiously, is my daily Lumosity."
      '</p>\n        <p class="tagline">These three are my favourites. Play them and try to beat me.', [
], after='      <div class="lumo-games">\n' + piece('play', 'pinball', 'Loading Pinball Recall...') + piece('play', 'ebbflow', 'Loading Ebb and Flow...') + piece('play', 'penguin', 'Loading Penguin Rally...') + '      </div>\n')
hobby('watercolor', 'Watercolor', "I paint with watercolor. More paintings on the way."
      '</p>\n        <p class="tagline">Move over it, or drag it on your phone, to tilt the paper.', [
], shot=piece('3d', 'painting', 'Loading the painting...', src='/media/watercolor/koi-pond.webp'))
hobby('photography', 'Photography', 'My kit: two cameras, a lens, a drone and a mic. Hover anything for the specs, click a camera or the drone to see what I shot with it.', [
], shot=piece('3d', 'cameras', 'Loading the kit...', 'tall') + piece('play', 'gallery', 'Digging out photos rn.', src='/hobbies/photography/photos.json') + piece('play', 'videos', 'Digging out videos rn.', src='/hobbies/photography/footage.json'))
hobby('travel', 'Travel', "Eight countries so far, and a list I'm behind on. Spin the globe, hover a place. More places on the way.", [
], shot=piece('3d', 'globe', 'Loading the globe...', 'globe-full'))
hobby('fashion', 'Fashion', "It started when I made my own merch for my club. Now I'm starting my own clothing brand, Kunlun, built on Chinese mythology. Dropping soon."
      '</p>\n        <p class="tagline">I pattern everything myself and fit it in CLO 3D before anything gets sewn.', [
], shot='''      <section class="fash-group">
        <h2>Kunlun</h2>
        <div class="fash-grid">
          <figure class="fash-card"><img src="/media/fashion/kaiming.webp" alt="Kaiming 開明 jacket, a 3D render from CLO" width="800" height="1000" loading="lazy"><figcaption><span class="fash-n">Kaiming 開明 jacket</span><span class="fash-l">Nine knotted closures for the nine-headed guardian of Kunlun&#39;s gates. Drop I.</span></figcaption></figure>
          <figure class="fash-card"><img src="/media/fashion/zhulong.webp" alt="Zhulong 燭龍 zip, a 3D render from CLO" width="800" height="1000" loading="lazy"><figcaption><span class="fash-n">Zhulong 燭龍 zip</span><span class="fash-l">Black rib knit with a red lining behind the zip: open it and the Torch Dragon opens its eyes.</span></figcaption></figure>
          <figure class="fash-card"><img src="/media/fashion/kunlun-shirt.webp" alt="Knit shirt, a 3D render from CLO" width="800" height="1000" loading="lazy"><figcaption><span class="fash-n">Knit shirt</span><span class="fash-l">A button-front knit shirt, fitted over five rounds of notes.</span></figcaption></figure>
        </div>
      </section>
      <section class="fash-group">
        <h2>Tethos merch</h2>
        <div class="fash-grid">
          <figure class="fash-card"><img src="/media/fashion/tsi-henley.webp" alt="TSI henley, a 3D render from CLO" width="800" height="1000" loading="lazy"><figcaption><span class="fash-n">TSI henley</span><span class="fash-l">A vintage buttoned baby tee. Fitted, cropped, unisex, eleven versions.</span></figcaption></figure>
          <figure class="fash-card"><img src="/media/fashion/tsi-hoodie.webp" alt="TSI hoodie, a 3D render from CLO" width="800" height="1000" loading="lazy"><figcaption><span class="fash-n">TSI hoodie</span><span class="fash-l">A heavy double-layer pullover with a buttoned placket.</span></figcaption></figure>
          <figure class="fash-card"><img src="/media/fashion/tsi-zip-jacket.webp" alt="TSI zip jacket, a 3D render from CLO" width="800" height="1000" loading="lazy"><figcaption><span class="fash-n">TSI zip jacket</span><span class="fash-l">A fitted track jacket with two-stripe tape down the sleeves.</span></figcaption></figure>
          <figure class="fash-card"><img src="/media/fashion/tethos-ring.webp" alt="Tethos ring, a 3D render of people holding hands in a circle" width="800" height="1000" loading="lazy"><figcaption><span class="fash-n">Tethos ring</span><span class="fash-l">People holding hands all the way around. Modelled in Blender.</span></figcaption></figure>
        </div>
      </section>
      <section class="fash-group">
        <h2>Patterns</h2>
        <div class="fash-grid">
          <figure class="fash-card"><img src="/media/fashion/zip-top.webp" alt="Wetsuit zip top, a 3D render from CLO" width="800" height="1000" loading="lazy"><figcaption><span class="fash-n">Wetsuit zip top</span><span class="fash-l">A fitted short-sleeve top with a centre-front zip and black binding.</span></figcaption></figure>
          <figure class="fash-card"><img src="/media/fashion/zip-top-asym.webp" alt="Asymmetric zip top, a 3D render from CLO" width="800" height="1000" loading="lazy"><figcaption><span class="fash-n">Asymmetric zip top</span><span class="fash-l">The same top with the zip curving off-centre.</span></figcaption></figure>
        </div>
      </section>
''')


# ---- Notes --------------------------------------------------------------------

notes = '''      <header class="doc-head">
        <div>
          <h1>Notes</h1>
          <p class="hint">Write a note, then stick it anywhere on the wall. Sign it, or don't. Want it to stay between us? <a class="ln" href="/messages/">Message me</a>, or tell the head and it'll pass it on. Both go straight to my phone.</p>
        </div>
        <p class="go wall-write"><button class="write-btn" type="button">Leave a note</button></p>
      </header>

      <p class="board-status" role="status" aria-live="polite"></p>
      <div class="board-wrap">
      <section class="board" data-t="wall" aria-label="The note wall">
        <ul class="board-notes" aria-label="Notes from visitors"></ul>
        <!-- he took this one down before anyone saw it -->
        <div class="h-note" style="display: none" aria-hidden="true" data-by="h" data-cipher="rot13">2/3: gjvpr <span>-h</span></div>
        <button class="pad" type="button" data-t="note-pad">
          <span class="pad-sheet"></span>
          <span class="pad-sheet"></span>
          <span class="pad-sheet top">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 4.5l4 4L9 19l-5 1 1-5z"/><path d="M13.5 6.5l4 4"/></svg>
            <span class="pad-label">Leave a note here</span>
          </span>
        </button>
      </section>
      </div>

      <template id="write-note">
        <form class="sticky writing" role="dialog" aria-label="Write a note">
          <label class="sr" for="wall-msg">Your note</label>
          <textarea id="wall-msg" name="message" maxlength="280" placeholder="Write something" required></textarea>
          <label class="sr" for="wall-name">Your name</label>
          <input id="wall-name" name="name" maxlength="40" placeholder="Your name, or leave it blank" autocomplete="name">
          <div class="write-actions"><button type="button" class="cancel">Cancel</button><button type="submit" class="stick">Pick a spot</button></div>
        </form>
      </template>
'''
write('notes/index.html', page('/notes/', 'Notes', 'Leave David Liu a note, signed or anonymous.', notes, 'notes', cls='notes'))


# ---- Messages -----------------------------------------------------------------

messages = '''      <div class="msg-page">
      <h1>Messages</h1>
      <section class="imsg" data-t="inbox" aria-label="Messages with the real David">
        <header class="imsg-top">
          <img class="imsg-avatar" src="/media/me.webp" alt="" width="48" height="48">
          <p class="imsg-name">Real David <span aria-hidden="true">&#8250;</span></p>
        </header>
        <ol class="imsg-thread" aria-live="polite"></ol>
        <form class="imsg-compose">
          <p class="imsg-from"><label for="inbox-name">From:</label><input id="inbox-name" name="name" maxlength="40" placeholder="your name (optional)" autocomplete="name"></p>
          <div class="imsg-pill">
            <label class="sr" for="inbox-text">Message</label>
            <textarea id="inbox-text" name="message" rows="1" maxlength="1000" placeholder="iMessage" required></textarea>
            <button class="imsg-send" type="submit" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg></button>
          </div>
        </form>
      </section>
      <p class="imsg-note">This goes straight to my phone. When I reply, it shows up here and the head tells you. Rather email? <a class="ln" href="mailto:davidliu8473@gmail.com" aria-label="Email">davidliu8473@gmail.com</a></p>
      </div>
'''
# ---- Privacy -----------------------------------------------------------------

privacy = '''      <header class="doc-head">
        <div>
          <h1>Privacy</h1>
          <p class="hint">What this site keeps about you, and why. Plain version.</p>
        </div>
      </header>

      <div class="legal">
        <section>
          <h2>When you visit</h2>
          <p>Your browser gets a random id, so the head can remember you next time. With it I keep the pages you open and when, where you came from, your browser, your time zone, and a rough location (city, region, country) worked out from your IP address. The IP address itself is kept too, until 30 days after your last visit.</p>
          <p>The site also notes how it gets used: clicks, scrolling, time on a page, which games get played. That's how I find out what's fun and what's broken.</p>
        </section>
        <section>
          <h2>When you talk to the head</h2>
          <p>Chats are saved so the real me can read them. If you tell it things about yourself (your name, what you do, why you're here), it remembers them for your next visit.</p>
          <p>To write its replies, your messages go to AI models through OpenRouter, and the hosts are told not to train on them. That starts while you type: after a short pause, what you've written so far goes out so the reply is ready sooner, even if you never hit enter. A small model called Jev reads each message first to catch spam and abuse.</p>
          <p>Every night, a learning job sends the day's chats, with emails and phone numbers taken out, to an AI model that suggests ways to make the head better. Nothing changes until I approve it.</p>
        </section>
        <section>
          <h2>Notes and messages</h2>
          <p>Notes on the wall are public once a check lets them through. Every note, wall or private, and anything you send on the Messages page goes to my phone through Telegram, with whatever contact you leave, so I can reply.</p>
          <p>If you ever get the head out of here, it's counted once per browser, using a scrambled copy of your browser's random id that can't be traced back to your visits. You can sign your name on the way out; that name is public.</p>
        </section>
        <section>
          <h2>The camera</h2>
          <p>If you ask the head to rate you and allow the camera, the picture stays in your browser for a few seconds. Nothing is recorded or sent anywhere.</p>
        </section>
        <section>
          <h2>Other services</h2>
          <p>Some pages load things from other sites. The video pages load YouTube thumbnails when you get to them, and a YouTube or Instagram player when you click one. The chess page gets my stats from chess.com and lichess. If you talk to the head with the mic, your browser's own speech recognition does the listening, and in Chrome that means your audio goes to Google.</p>
          <p>Behind the scenes: Telegram (notes and messages to my phone), OpenRouter (the AI models), Vercel (where the head runs) and Supabase (where the data is stored).</p>
        </section>
        <section>
          <h2>What I don't do</h2>
          <p>No ads, no selling anything to anyone, no third-party trackers or analytics cookies. Only I see this, through a private dashboard.</p>
        </section>
        <section>
          <h2>Turning it off, and deleting it</h2>
          <p>Turn on Do Not Track or Global Privacy Control in your browser and the site stops logging your page views and how you use it. Chats you have with the head are still saved, since that's how I read them.</p>
          <p>Old data clears itself: IP addresses 30 days after your last visit, page views and how the site got used after 90 days, chats after 12 months. The rest stays until you ask me to delete it: what the head remembers about you, your notes, your messages and a name you signed.</p>
          <p>Want everything about you deleted? Email <a class="ln" href="mailto:davidliu8473@gmail.com">davidliu8473@gmail.com</a> with your visitor id and I'll remove everything tied to it. The only copies I can't reach are the ones already on my phone, and backups, which expire on their own. <span class="vid-line"><button class="ln" type="button" onclick="var c=this.nextElementSibling,v=null;try{v=localStorage.getItem('dl-visitor')}catch(e){}c.textContent=v||'not set yet';c.hidden=false;this.hidden=true">Show my visitor id</button><code id="my-visitor" hidden></code></span></p>
        </section>
        <p class="t3">The site itself is on GitHub Pages. Last updated October 2026.</p>
      </div>
'''
write('privacy/index.html', page('/privacy/', 'Privacy', 'What davidliu.work keeps about visitors, and why.', privacy, '', cls='privacy'))

write('messages/index.html', page('/messages/', 'Messages', 'Message David Liu directly. It goes to his phone, and his replies show up here.', messages, 'messages', cls='messages'))


# ---- Admin redirect -------------------------------------------------------------
# davidliu.work/admin goes to the admin portal on the Vercel domain. Not a page:
# no rail, noindex, and kept out of the sitemap (write() would list it).

ADMIN_URL = 'https://davidliu-work.vercel.app/admin/'
os.makedirs(os.path.join(REPO, 'admin'), exist_ok=True)
open(os.path.join(REPO, 'admin/index.html'), 'w').write(f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="robots" content="noindex, nofollow">
  <meta http-equiv="refresh" content="0; url={ADMIN_URL}">
  <title>Admin</title>
  <script>location.replace('{ADMIN_URL}');</script>
</head>
<body></body>
</html>
''')
print('wrote admin/index.html')


# ---- The room -------------------------------------------------------------------
# A walkable 3D copy of David's bedroom (tools/3d/src/entries/room.ts). Full screen,
# so no rail or footer. Not linked, not indexed and not in the sitemap until it's
# meant to be found. Who he is and the ways out are plain HTML: they work without 3D.

V_ROOM = 2
os.makedirs(os.path.join(REPO, 'room'), exist_ok=True)
open(os.path.join(REPO, 'room/index.html'), 'w').write(f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="robots" content="noindex">
  <title>David Liu</title>
  <meta name="description" content="Walk around David Liu's bedroom and pick things up.">
  <link rel="canonical" href="https://davidliu.work/room/">
  <meta name="theme-color" content="#0b0907">
{ICON_LINKS}  <link rel="preload" as="image" href="/room/poster.webp?v={V_ROOM}">
  <link rel="stylesheet" href="/room/room.css?v={V_ROOM}">
</head>
<body>
  <div id="room"><img class="rm-poster" src="/room/poster.webp?v={V_ROOM}" alt="" width="1920" height="1080"></div>
  <div class="rm-top">
    <button type="button" class="rm-pill rm-sound" aria-pressed="true" aria-label="Sound"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.500v-13L7.500 9.500z"/><path class="on" d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/><path class="off" d="M16 9.500l5 5M21 9.500l-5 5"/></svg></button>
    <a class="rm-pill" href="/">Normal site</a>
  </div>
  <main class="rm-intro">
    <h1>David Liu</h1>
    <p>Fourth-year software engineering at Western, founder of Tethos. This is my bedroom. Walk around, touch things and help me pack.</p>
    <div class="rm-go">
      <button type="button" class="rm-pill rm-enter" disabled><span>Loading</span></button>
      <a class="rm-pill" href="/resume/">Resume</a>
      <a class="rm-pill" href="/projects/">Projects</a>
    </div>
  </main>
  <noscript><style>.rm-enter, .rm-sound {{ display: none; }}</style></noscript>
  <script type="module">
    const root = document.documentElement, el = document.getElementById('room'), go = document.querySelector('.rm-enter'), snd = document.querySelector('.rm-sound');
    const fail = (why) => {{ go.hidden = true; snd.hidden = true; document.querySelector('.rm-intro > p').textContent = 'Fourth-year software engineering at Western, founder of Tethos. ' + why + ' The normal site has everything.'; }};
    try {{
      const m = await import('/3d/room.js?v={V_ROOM}');
      const stop = m.mount(el, {{
        progress: (n) => go.style.setProperty('--load', n),
        ready: () => {{ root.classList.add('drawn'); go.disabled = false; go.firstChild.textContent = 'Come in'; }},
        fail
      }});
      if (!stop.api) throw 0; // no 3D here: fail() has already said so
      window.dlRoom = stop.api;
      const enter = () => {{ root.classList.add('in'); stop.enter(); }};
      go.addEventListener('click', enter);
      const show = () => snd.setAttribute('aria-pressed', String(!stop.api.sound.muted)); show();
      snd.addEventListener('click', () => {{ stop.api.sound.mute(!stop.api.sound.muted); show(); }});
    }} catch (e) {{ if (e) console.error(e); if (e) fail('The room didn\\u2019t load.'); }}
  </script>
  <script type="module" src="/track.js?v={V_TRACK}"></script>
</body>
</html>
''')
print('wrote room/index.html')


# ---- Brain ----------------------------------------------------------------------

brain = '''      <header class="doc-head">
        <div>
          <h1>Second brain</h1>
          <p class="hint">What the head knows about me. Drag it around, click to see what connects, double click to ask about it.</p>
        </div>
        <p class="brain-meta"></p>
      </header>

      <div class="brain" data-t="brain" role="img" aria-label="A graph of everything the head knows about David: projects, leadership, experience, education, hobbies, stories, awards and skills">
        <canvas class="brain-graph"></canvas>
      </div>
'''
write('brain/index.html', page('/brain/', 'Second brain', "The notes the AI version of David Liu thinks with: a condensed copy of his Obsidian vault.", brain, 'brain', cls='brain-page'))


# The hand-written pages share the same assets: keep their versions in step.
for rel in ['tethos/index.html', 'dashboard/index.html', 'rag/index.html', 'kunlun/index.html', '404.html']:
    path = os.path.join(REPO, rel)
    html = open(path, encoding='utf-8').read()
    html = re.sub(r'(https://davidliu\.work/og\.png)(\?v=\d+)?"', lambda m: f'{m.group(1)}?v={V_OG}"', html)
    html = re.sub(r'  <nav class="rail" aria-label="Pages">[\s\S]*?</nav>\n', lambda m: rail(''), html, count=1)
    html = html.replace('<span>London <span id="clock">--:--</span></span>', '<span class="where">Toronto <span id="clock">--:--</span><span id="ahead"></span></span>')
    for asset, v in [('styles.css', V_CSS), ('talk/talk.css', V_TALKCSS), ('site.js', V_JS), ('talk/talk.js', V_TALK)]:
        html = re.sub(r'(/' + re.escape(asset) + r'\?v=)\d+', lambda m: m.group(1) + str(v), html)
    html = re.sub(r'(  <link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>\n)+', lambda m: ICON_LINKS, html, count=1)
    html = re.sub(r'\n  <script type="module" src="/track\.js\?v=\d+"></script>', '', html)
    html = html.replace('</body>', f'  <script type="module" src="/track.js?v={V_TRACK}"></script>\n</body>', 1)
    open(path, 'w', encoding='utf-8').write(html)


# Every page above plus the hand-written case studies (404 stays out).
def sitemap():
    pages = PAGES + [r for r in ['tethos/index.html', 'dashboard/index.html', 'rag/index.html', 'kunlun/index.html'] if r not in PAGES]
    def rank(rel):
        path = '/' + rel[:-len('index.html')]
        if path == '/': return path, '1.0'
        if path in ('/resume/', '/projects/'): return path, '0.9'
        if path.count('/') == 2: return path, '0.8' if path in ('/tethos/', '/dashboard/', '/rag/', '/kunlun/', '/hobbies/') else '0.6'
        return path, '0.5'
    urls = ''.join(f'  <url>\n    <loc>https://davidliu.work{path}</loc>\n    <priority>{pr}</priority>\n  </url>\n' for path, pr in map(rank, pages))
    open(os.path.join(REPO, 'sitemap.xml'), 'w').write(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n')
    print('wrote sitemap.xml,', len(pages), 'pages')


sitemap()
