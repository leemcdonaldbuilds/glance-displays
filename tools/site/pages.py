"""The words on the extra site pages. build.py turns each entry into a page.

{{fig:NAME}} drops in the drawing and screenshot link for NAME from features.html."""

NAV = [('/features.html', 'Features'), ('/help/', 'Help'), ('/compare/', 'Compare'), ('/faq.html', 'FAQ'), ('/#build', 'Download')]
NEXT = '<span class="tag">Next build</span>'


def section(title, intro, inner, id=''):
    i = f' id="{id}"' if id else ''
    head = f'<header class="section-head" data-reveal>\n        <h2>{title}</h2>\n' + (f'        <p>{intro}</p>\n' if intro else '') + '      </header>\n'
    return f'\n  <section class="section"{i}>\n    <div class="wrap">\n      {head}{inner}\n    </div>\n  </section>\n'


def items(rows, four=False):
    cls = 'items items-4' if four else 'items'
    out = ''.join(f'\n        <li class="item" data-reveal><h3>{h}</h3>{"".join(f"<p>{p}</p>" for p in ps)}</li>' for h, *ps in rows)
    return f'<ul class="{cls}" role="list">{out}\n      </ul>'


def feature(title, paras, fig, flip=False):
    cls = 'feature feature-flip' if flip else 'feature'
    text = ''.join(f'\n            <p>{p}</p>' for p in paras)
    return f'\n      <article class="{cls}" data-reveal>\n        <div class="feature-text">\n          <h3>{title}</h3>{text}\n        </div>\n        {{{{fig:{fig}}}}}\n      </article>'


def prose(html):
    return f'\n  <section class="section section-tight">\n    <div class="wrap">\n      <div class="prose" data-reveal>\n{html}\n      </div>\n    </div>\n  </section>\n'


def next_links(links):
    li = ''.join(f'<li><a href="{h}">{l}</a></li>' for h, l in links)
    return f'\n  <section class="section section-tight">\n    <div class="wrap">\n      <div class="readnext" data-reveal><h2>Read next</h2><ul role="list">{li}</ul></div>\n    </div>\n  </section>\n'


def table(head, rows):
    th = ''.join(f'<th scope="col">{h}</th>' for h in head)
    body = ''.join('<tr><th scope="row">' + r[0] + '</th>' + ''.join(f'<td>{c}</td>' for c in r[1:]) + '</tr>' for r in rows)
    return f'<div class="table-scroll"><table class="compare"><thead><tr>{th}</tr></thead><tbody>{body}</tbody></table></div>'


YES, NO, SOME = '<span class="yes">Yes</span>', '<span class="no">No</span>', '<span class="some">Partly</span>'

PAGES = []


def add(path, nav, title, h1, desc, lead, body, crumbs=None):
    PAGES.append(dict(path=path, nav=nav, title=title, h1=h1, desc=desc, lead=lead, body=body, crumbs=crumbs))


F = [('/features.html', 'Features')]
H = [('/help/', 'Help')]
C = [('/compare/', 'Compare')]

# ---------------------------------------------------------------- features
add('/features/scenes.html', '/features.html', 'Scenes', 'Scenes',
    'A scene is one saved arrangement of your screens. Switch from the tray, a shortcut, your phone or a Stream Deck.',
    'A scene is one saved arrangement: which screens are on, where they sit, how they are set up and where sound comes out. You switch between them instead of between settings pages.',
    section('What a scene holds', '', items([
        ('Which screens are on', 'Turn screens on and off per scene. A TV scene can switch every monitor off.'),
        ('Where they sit', 'Drag screens on the map. They snap together the way they do in Windows.'),
        ('How each is set up', "Resolution, refresh rate, scale and rotation, per scene. Anything left on Default uses the screen's usual settings."),
        ('The main display', 'Which screen gets the taskbar and new windows.'),
        ('Sound', 'An output for the scene, so the TV scene plays through the TV.'),
        ('A picture and a shortcut', 'A photo or icon so you can tell scenes apart in the tray, and a keyboard shortcut.'),
    ]))
    + section('Switching', '', feature('From the tray', [
        'Click the tray icon and pick a scene. If a scene needs a screen that is off or showing another computer, the menu says so before you click.',
        'Every scene can also have a keyboard shortcut, and the phone page, a Stream Deck key and the HTTP API can all start one.'], 'tray')
        + feature('On a map you can drag', [
        'Arrange screens by dragging them. Click one to set what it does in this scene.',
        'The small "Right now" picture in the corner shows what your real desktop is doing while you edit a scene you are not on.'], 'map', True))
    + section('When a screen is missing', '', items([
        ('It starts anyway', 'A scene that wants a screen that is off, or showing another computer, starts straight away with the screens that are there. A keyboard shortcut is never held up.'),
        (f'Bring it back {NEXT}', "A small pill by the tray then offers to fetch the rest. Ignore it and nothing happens. Say yes and Glance wakes the TV or switches the monitor's input, then applies the scene again, with a spinner while it works."),
        ('Hold my layout', 'Windows likes to add a screen to the desktop the moment it turns on. With this setting on, Glance puts your scene back.'),
        ('Keep it or go back', 'The first time you switch to a new layout Glance asks whether to keep it. If nobody answers in 15 seconds your screens go back, so a layout that leaves you looking at a black screen undoes itself. Each kept layout is remembered, so it only asks once.'),
    ]))
    + next_links([('/help/first-scene.html', 'Guide: make your first scene'), ('/features/inputs.html', 'Monitor inputs and power'), ('/features/remote.html', 'Phone, Stream Deck and API')]),
    F)

add('/features/inputs.html', '/features.html', 'Monitor inputs and power', 'Monitor inputs and power',
    'Glance can switch a monitor to another computer and turn it off over the display cable, using DDC/CI.',
    'Many monitors take commands over the display cable, a standard called DDC/CI. For those, Glance can press the input button for you, so "send the main monitor to the work laptop" is one click.',
    section('Switching inputs', '', feature('One click, by name', [
        "The tray menu and each monitor's page list its sockets with what is plugged into each, so you pick \"Mac\", not \"DisplayPort 2\".",
        'Glance reads which input a monitor is on, so it can tell a monitor that is showing another computer from one that is off.'], 'input'))
    + section('What to know', '', items([
        ('It needs DDC/CI', "Most desktop monitors from the last ten years have it, sometimes switched off in the monitor's own menu. TVs and some monitors do not take these commands, and Glance tells you which."),
        ('Some monitors go quiet', 'A monitor only answers while Windows is using it. When it cannot be asked, Glance remembers the last input it reported.'),
        ('KVMs and switch boxes', "If a socket is fed through a KVM or switch box, the box picks the computer, so changing the monitor's input may not get you the one you want. Glance knows this from your cable map and warns you on the monitor's page, in the tray and on the phone."),
        ('Turning monitors off', "Glance can put a monitor to sleep over the same cable. Waking it again usually needs the monitor's own button, because a sleeping monitor stops listening."),
        (f'Linked computers help {NEXT}', 'Two computers running Glance tell each other when a screen changes, so each knows which one a shared monitor is showing, even when it cannot ask the monitor itself.'),
        ('Mac and Linux', 'The Linux build switches inputs through ddcutil. The macOS build cannot switch inputs yet.'),
    ]))
    + next_links([('/help/switch-monitor.html', 'Guide: send a monitor to another computer'), ('/help/kvm.html', 'Guide: KVMs and switch boxes'), ('/help/troubleshooting.html', 'When a monitor ignores Glance')]),
    F)

add('/features/cables.html', '/features.html', 'Computers and cables', 'Computers and cables',
    'Draw what is plugged into what, switch boxes and KVMs included, so Glance names things properly and knows what it can and cannot switch.',
    "Tell Glance which computer goes into which socket, directly or through a switch box. It works out this computer's own cables from what it can see, and you draw the rest.",
    section('The cable map', '', feature('Drag to draw a cable', [
        'Drag from a computer to a socket to draw a cable. Add a switch box and draw cables in and out of it.',
        'With the wiring known, Glance names things properly ("Send Left monitor to the Work laptop") and tells you which button to press when a screen is on the wrong computer.'], 'cables'))
    + section('What it is used for', '', items([
        ('Names in menus', 'Inputs are named after the computer on them, not the socket.'),
        ('Why a scene cannot start', 'Warnings say whether a screen is off, on another computer, or behind a switch that needs pressing.'),
        ('Switch box cautions', 'Where a socket goes through a box, Glance says the box picks the computer instead of pretending an input change will do it.'),
        ('Per-scene view', 'Each scene shows which cables and which sound output it uses. Everything else fades.'),
    ]))
    + next_links([('/help/kvm.html', 'Guide: KVMs and switch boxes'), ('/features/inputs.html', 'Monitor inputs and power')]),
    F)

add('/features/sound.html', '/features.html', 'Sound', 'Sound',
    "Each scene can pick a sound output. Rename outputs, cap their volume and, if you like, set each app's volume.",
    'Sound follows the scene. Switch to the TV scene and sound moves to the TV, go back to the desk and it returns to your speakers.',
    section('What you can do', '', items([
        ('Sound per scene', 'Each scene can name an output. Leave it blank and the scene does not touch sound.'),
        ('Better names', 'Rename outputs, so "Realtek Digital Output (2)" becomes "Desk speakers".'),
        ('Two favourites in the tray', 'Pick two outputs for the tray menu, each with its own volume slider.'),
        ('A soft maximum', 'Set a cap per output, so the TV never goes above 50 even if something asks it to.'),
        (f'A chime {NEXT}', 'A short two-note sound when you change the volume, so you can hear the new level.'),
        (f'Per-app volume {NEXT}', 'Optional. Every app making sound gets its own slider and mute, with its icon, in the sidebar, Settings and the tray menu. Windows only.'),
    ]))
    + next_links([('/features/scenes.html', 'Scenes'), ('/features/tvs.html', 'TVs')]),
    F)

add('/features/tvs.html', '/features.html', 'TVs', 'TVs',
    'Glance asks a TV whether it is really on, and after a one-time pairing can switch a Sony TV on, off and to the right HDMI input.',
    'A TV on a long cable is awkward. In standby it still looks connected to Windows, and it ignores the commands monitors take over the cable. So Glance talks to it over your home network instead.',
    section('What works', '', items([
        ('Is it really on', 'Glance asks the TV over your network whether it is on, so a scene can warn you before it starts. Sony TVs today.'),
        (f'Pair once {NEXT}', "Press \"Show a PIN on the TV\" on the TV's page and type the four digits it shows. The TV then takes commands from Glance."),
        (f'On, off and the right input {NEXT}', "After pairing Glance can switch the TV on, switch it off and put it on this computer's HDMI socket. It can also tell when the TV is on but showing something else."),
        (f'Scenes switch it off {NEXT}', 'Choose "On and off" and a scene that leaves the TV out puts it in standby.'),
    ]))
    + section('Honest limits', '', items([
        ('Tested on one TV', 'All of this was tested on one Sony Bravia. Roku is written but untested. LG, Samsung and others are not done yet.'),
        ('Wake-on-LAN was not enough', 'The test TV ignored wake-up packets even with Remote start on, which is why pairing exists.'),
        ('The pass lives on your PC', "The pass the TV hands over is kept in Glance's settings file, and in backups you make. Glance swaps it for a fresh one each time it starts."),
    ]))
    + next_links([('/help/pair-tv.html', 'Guide: pair a Sony TV'), ('/features/scenes.html', 'Scenes')]),
    F)

add('/features/remote.html', '/features.html', 'Phone, Stream Deck and API', 'Phone, Stream Deck and the API',
    'Switch scenes and monitor inputs from your phone, another computer, a Stream Deck or anything that can send a web request.',
    'Glance on one computer can take requests from other devices on your home network. They all use the same link, and the key in that link is what lets them in.',
    section('The ways in', '', feature('A page for your phone', [
        'Turn on the phone remote in Settings, press Copy phone link and open it on your phone. The page lists your scenes and screens and switches them. Add it to your home screen and it behaves like an app.'], 'phone')
        + feature('Other computers and a Stream Deck', [
        "Link two computers running Glance with a PIN and each can switch the other's scenes from its own sidebar.",
        'The Stream Deck plugin turns a key into a scene. It has not been tested on a real Stream Deck yet.'], 'devices', True))
    + section('For tinkerers', '', items([
        ('HTTP API', 'POST /api/scene with a scene name, /api/input with a screen and an input, /api/power to switch one off. GET /api/state lists everything.'),
        ('Home network only', 'The remote listens on port 7420 and only answers devices on private addresses. Nothing goes through a cloud service.'),
        ('The key is the lock', 'Anyone with the link can switch your screens. New key cuts off every phone and computer at once.'),
        ('Off until you turn it on', 'The remote does nothing until you switch it on in Settings.'),
    ]))
    + next_links([('/help/phone-remote.html', 'Guide: set up the phone remote'), ('/help/link-computers.html', 'Guide: link two computers')]),
    F)

# ---------------------------------------------------------------- help
help_rows = [
    ('/help/install.html', 'Install Glance', 'Download, get past the unsigned warning, and the choices the installer asks.'),
    ('/help/first-scene.html', 'Make your first scene', 'From the "Current" scene to two scenes and a shortcut.'),
    ('/help/switch-monitor.html', 'Send a monitor to another computer', 'Input switching over the display cable, and naming what is on each socket.'),
    ('/help/kvm.html', 'KVMs and switch boxes', 'How to draw a box on the cable map and what Glance can and cannot do with one.'),
    ('/help/pair-tv.html', 'Pair a Sony TV', 'So Glance can switch it on, off and to the right input.'),
    ('/help/phone-remote.html', 'Set up the phone remote', 'Turn it on, scan the code, keep it safe.'),
    ('/help/link-computers.html', 'Link two computers', 'Pair with a PIN so each can switch the other.'),
    ('/help/backup.html', 'Back up and move your settings', 'Save everything to a file and bring it back.'),
    ('/help/troubleshooting.html', 'When something does not work', 'A monitor ignores Glance, a black screen, a TV that will not wake.'),
]
add('/help/index.html', '/help/', 'Help', 'Help and guides',
    'Short guides for setting up Glance: installing, scenes, input switching, KVMs, TVs, the phone remote and linked computers.',
    'Short guides, one job each. If something here is wrong or missing, <a href="https://github.com/lmcdonald18/glance-displays/issues">open an issue</a>.',
    section('Guides', '', '<ul class="guides" role="list">' + ''.join(f'<li data-reveal><a href="{h}"><b>{t}</b><span>{d}</span></a></li>' for h, t, d in help_rows) + '</ul>'))


def walkthrough(html, anim, alt):
    """The guide's text beside a drawing that acts out its numbered steps. The drawing
    lights up the step it is showing, and clicking a step jumps the drawing to it."""
    html = html.replace('<ol>', '<ol id="steps">', 1)
    return (f'\n  <section class="section section-tight">\n    <div class="wrap guide-split">\n'
            f'      <figure class="guide-fig">\n'
            f'        <div class="motion" data-anim="guide-{anim}" data-steps-for="steps">\n'
            f'          <img src="/img/anim/guide-{anim}-poster.webp" width="1440" height="900" decoding="async" alt="A drawing of these steps. {alt}">\n'
            f'        </div>\n'
            f'        <p class="motion-bar"><span class="motion-note">Click a step to see it in the drawing.</span></p>\n'
            f'      </figure>\n'
            f'      <div class="prose">\n{html}\n      </div>\n    </div>\n  </section>\n')


def guide(path, title, desc, lead, html, nxt, anim=None, alt=''):
    main = walkthrough(html, anim, alt) if anim else prose(html)
    add(path, '/help/', title, title, desc, lead, main + next_links(nxt), H)


guide('/help/install.html', 'Install Glance', 'How to download and install Glance on Windows, including the unsigned app warning.',
    'Glance is a small tray app. The installer takes under a minute.',
    '''<h2>Windows</h2>
<ol>
<li>Go to the <a href="https://github.com/lmcdonald18/glance-displays/releases">releases page</a> and download the file ending <code>x64-setup.exe</code>.</li>
<li>Run it. Glance is not signed yet, so Windows shows "Windows protected your PC". Choose <b>More info</b>, then <b>Run anyway</b>.</li>
<li>The installer asks two things: whether Glance starts when you sign in, and whether it checks GitHub for new versions. You can change both later in Settings.</li>
<li>Glance opens with a short tour, then finds your screens and makes one scene called <b>Current</b> that matches how they are now.</li>
</ol>
<p>It installs for your user only, into your own app folder, so it does not need an administrator password.</p>
<h2>Updates</h2>
<p>If you let it, Glance checks GitHub for a new release. When there is one, Settings shows it and Glance downloads and installs it itself, then restarts. Test builds marked as pre-releases are not offered automatically.</p>
<h2>macOS and Linux</h2>
<p>Builds exist on the same releases page: a <code>.dmg</code> for macOS and <code>.AppImage</code> and <code>.deb</code> files for Linux. Nobody has run them against real screens yet. On macOS, right-click Glance and choose <b>Open</b> the first time, because it is not signed. If you try either, the <a href="https://github.com/lmcdonald18/glance-displays/blob/main/docs/TESTING.md">test guide</a> says what to check.</p>''',
    [('/help/first-scene.html', 'Make your first scene'), ('/help/troubleshooting.html', 'When something does not work')])

guide('/help/first-scene.html', 'Make your first scene', 'Make a second scene in Glance, give it a picture and a keyboard shortcut, and switch between them.',
    'You start with one scene called Current. This guide adds a second and a shortcut for each.',
    '''<ol>
<li>Open Glance from the tray icon. Your screens are on the map in the middle and <b>Current</b> is in the list on the left.</li>
<li>Rename <b>Current</b> to something you will recognise, such as "Desk". Click its name in the panel on the right.</li>
<li>Press <b>New scene</b>. It starts as a copy of the one you were on.</li>
<li>Click a screen on the map and choose what it does in this scene: on or off, main display, resolution, refresh rate, scale and rotation. Drag screens to move them.</li>
<li>Pick a sound output for the scene if you want sound to move with it.</li>
<li>Give it a picture and a keyboard shortcut.</li>
<li>Switch to it from the tray. The first time, Glance asks whether to keep the new layout. Press <b>Keep it</b>. After that it switches without asking.</li>
</ol>
<p>If a screen the scene needs is off or showing another computer, the scene starts anyway and a pill by the tray offers to bring it back.</p>''',
    [('/features/scenes.html', 'Everything scenes can do'), ('/help/switch-monitor.html', 'Send a monitor to another computer')], anim='first-scene',
    alt='Glance opens from the tray with one scene called Current. It is renamed Desk. New scene from this one makes a second scene. The side monitor is dragged into line, the sound output is set to Headphones, an amber picture and the shortcut Alt + 2 are chosen. The new scene is picked from the tray menu and Keep it is pressed.')

guide('/help/switch-monitor.html', 'Send a monitor to another computer', "Use Glance to switch a monitor's input between two computers over DDC/CI.",
    'If a monitor has two computers plugged into it, Glance can press its input button for you.',
    '''<ol>
<li>Check DDC/CI is on in the monitor's own menu. It is often under Other, System or Setup. Most monitors ship with it on.</li>
<li>Open the monitor's page in Glance. If it lists the monitor's sockets, Glance can switch it. If it says it cannot, the monitor does not take commands over that cable.</li>
<li>Open <b>Computers and cables</b> and draw a cable from your other computer to the socket it uses. Glance has already drawn this computer's own cable.</li>
<li>Now the tray menu offers "Send Right monitor to the Mac", and the monitor's page lists each socket by computer.</li>
</ol>
<h2>Getting it back</h2>
<p>A monitor that is showing another computer often stops answering this one. Glance keeps the last input it saw, so it knows the monitor is away. To bring it back use the tray, the monitor's page, the phone page, or start a scene that needs it and accept the offer to bring it back.</p>
<p>If you run Glance on both computers and link them, each tells the other when a screen changes, so both stay in step.</p>''',
    [('/help/kvm.html', 'KVMs and switch boxes'), ('/help/troubleshooting.html', 'When a monitor ignores Glance')], anim='switch-monitor',
    alt="In the side monitor's own menu, DDC/CI is turned on. In Glance the Side monitor page lists its sockets: DisplayPort, HDMI 1 and HDMI 2. On Computers and cables a cable is drawn from the Mac to HDMI 1. Then the tray menu offers Send Side monitor to the Mac, and after a click the side monitor shows as away on the Mac.")

guide('/help/kvm.html', 'KVMs and switch boxes', 'How Glance handles monitors fed through a KVM or HDMI switch box, and why changing the monitor input may not help.',
    'A KVM or switch box sits between your computers and a monitor and picks which one gets through. Glance cannot press its button, but it can know it is there.',
    '''<h2>Draw it on the cable map</h2>
<ol>
<li>Open <b>Computers and cables</b> and press <b>Add a switch or KVM</b>. Name it after the box, for example "Desk KVM".</li>
<li>Draw a cable from each computer into the switch.</li>
<li>Draw a cable from the switch to the monitor socket it plugs into.</li>
</ol>
<h2>What changes</h2>
<ul>
<li>That socket now reads "This PC or Mac, through Desk KVM".</li>
<li>The monitor's page, the tray menu and the phone page warn that the box picks the computer, so changing the monitor's input may not get you the one you want.</li>
<li>When a scene cannot start because a screen is behind the box on the other computer, the warning says to press the button on the box.</li>
</ul>
<h2>Why Glance cannot switch the box</h2>
<p>Most KVMs have no way for software to press their button. Some can be switched with a keyboard hotkey or over USB, but there is no common standard, so Glance does not try.</p>''',
    [('/features/cables.html', 'Computers and cables'), ('/help/switch-monitor.html', 'Send a monitor to another computer')], anim='kvm',
    alt="On Computers and cables, Add a switch or KVM is pressed and the new box is named Desk KVM. Cables are drawn from This PC and from the Mac into it, then from it to the main monitor's HDMI 1 socket, which now reads This PC or Mac, through Desk KVM. The monitor's page then shows a caution note: the box picks which computer shows there.")

guide('/help/pair-tv.html', 'Pair a Sony TV', 'Pair Glance with a Sony TV using the PIN it shows, so Glance can switch it on, off and to the right HDMI input.',
    'Pairing lets Glance switch a Sony TV on and off and pick its input. You do it once.',
    '''<ol>
<li>Make sure the TV and the computer are on the same home network, and switch the TV on with its remote.</li>
<li>In Glance, open the TV's page. If Glance has not found its network address yet, it says so and asks for it.</li>
<li>Press <b>Show a PIN on the TV</b>. The TV shows four digits.</li>
<li>Type them into Glance and press <b>Pair</b>. The page now says "Paired with this TV".</li>
<li>Pick which HDMI socket this computer is plugged into.</li>
<li>Choose what Glance may do: offer to switch it on, or switch it on and off with your scenes.</li>
</ol>
<h2>If the TV shows no PIN</h2>
<p>On the TV, look under Settings, Network, Home network, IP control. Authentication should allow "Normal". The menu names vary by model.</p>
<h2>Other brands</h2>
<p>Only Sony works today. Roku code exists but nobody has tried it. If you have an LG or Samsung and fancy helping, <a href="https://github.com/lmcdonald18/glance-displays/issues">say so in an issue</a>.</p>''',
    [('/features/tvs.html', 'What Glance does with TVs'), ('/help/troubleshooting.html', 'When something does not work')], anim='pair-tv',
    alt='The TV is switched on. In Glance the pointer opens the Living room TV page and presses Show a PIN on the TV. The TV shows four digits, they are typed into Glance and Pair is pressed. The page says Paired with this TV. HDMI 2 is picked as the socket this computer uses, then Offer to switch it on.')

guide('/help/phone-remote.html', 'Set up the phone remote', 'Turn on the Glance phone remote, open it on your phone and keep the link safe.',
    'The phone remote is a small web page Glance serves on your home network. No app store, no account.',
    '''<ol>
<li>Open Glance, go to Settings, then Network, and turn on the phone remote.</li>
<li>Windows may ask whether Glance can use private networks. Allow private only.</li>
<li>Press <b>Copy phone link</b> and open the link on your phone. The page lists your scenes and screens.</li>
<li>Add it to your home screen so it opens like an app.</li>
</ol>
<h2>Keeping it safe</h2>
<ul>
<li>The link contains a key. Anyone with the link, on your network, can switch your screens. Keep it to your own devices.</li>
<li><b>New key</b> in Settings cuts off every phone and computer at once. Copy the new phone link to get back in.</li>
<li>Glance only answers devices on private home addresses.</li>
</ul>''',
    [('/features/remote.html', 'Phone, Stream Deck and the API'), ('/help/link-computers.html', 'Link two computers')], anim='phone-remote',
    alt="In Glance Settings, on the Network tab, the phone remote is turned on. Windows asks about networks and only Private is ticked. Copy phone link is pressed and the page opens on a phone, listing the scenes. The page is added to the phone's home screen. Opened from there, a tap on Couch switches the desk: the monitors go off and the TV comes on.")

guide('/help/link-computers.html', 'Link two computers', 'Pair two computers running Glance with a PIN so each can switch the other and they share screen state.',
    'Two computers that share a desk can each run Glance and talk to each other.',
    '''<ol>
<li>Install Glance on both computers and turn on the phone remote on both. Linking uses the same connection.</li>
<li>On one computer open Settings, Network. Glance looks for others on your network.</li>
<li>Press <b>Pair</b> next to the other computer. It shows a six digit PIN. Type it on the first one and press <b>Link</b>.</li>
<li>Each computer now shows the other in its sidebar under Other computers, with its scenes.</li>
</ol>
<h2>What linking gives you</h2>
<ul>
<li>Start the other computer's scenes from this one.</li>
<li>They tell each other when a screen changes, so each knows which computer a shared monitor is showing. This is in the next build and has not been tried on a Mac yet.</li>
</ul>''',
    [('/help/switch-monitor.html', 'Send a monitor to another computer'), ('/features/remote.html', 'Phone, Stream Deck and the API')], anim='link-computers',
    alt='Two computers, Home PC and Work laptop, both running Glance. The phone remote is turned on on each. On Home PC, Settings, Network finds Work laptop and Pair is pressed. Work laptop shows a six digit PIN, which is typed on Home PC before pressing Link. Each now lists the other in its sidebar under Other computers.')

guide('/help/backup.html', 'Back up and move your settings', 'Save every Glance setting to a file, restore it, or start fresh to try the setup again.',
    "All of Glance's settings live in one file. You can save a copy whenever you like.",
    '''<ol>
<li>Open Settings, then Backup.</li>
<li>Press <b>Save backup</b>. Glance saves a file to Documents\\Glance backups.</li>
<li>To restore, pick a backup from the list. Glance saves the current settings first, so you can undo a restore.</li>
</ol>
<p><b>Start fresh</b> also saves a backup first, then runs the tour again. Handy for trying a new desk layout without losing the old one.</p>
<p>Backups include a paired TV's pass. Treat the file like a key.</p>''',
    [('/help/first-scene.html', 'Make your first scene')], anim='backup',
    alt='In Glance Settings the Backup tab is opened and Save backup is pressed. A new file appears in the Glance backups folder in Documents and at the top of Your backups. Then Restore is pressed on an older backup and Replace my setup confirms it. Glance first saves the current setup, listed as Saved before a restore.')

guide('/help/troubleshooting.html', 'When something does not work', 'Fixes for common Glance problems: monitors that ignore input commands, black screens, TVs that will not wake.',
    'The usual suspects, roughly in order of how often they come up.',
    '''<h2>A monitor ignores input changes</h2>
<ul>
<li>Turn on DDC/CI in the monitor's own menu.</li>
<li>Some docks, adaptors and KVMs do not pass DDC/CI through. Try a direct cable to check.</li>
<li>Some monitors only answer while Windows is using them. Glance turns the monitor's picture on before it asks, but a few still refuse.</li>
</ul>
<h2>I ended up with a black screen</h2>
<p>Wait 15 seconds, or press Esc. The first time you try a layout, Glance puts the old one back if nobody presses Keep it.</p>
<h2>A monitor shows as "Connected, not in use" when it is on the other computer</h2>
<p>Glance only knows what the monitor last told it. If you change the input with the monitor's own buttons while Windows is not using it, Glance cannot see that. Running Glance on the other computer and linking them fixes most of these.</p>
<h2>The TV will not wake</h2>
<ul>
<li>Pair it first. Unpaired Sony TVs refuse power-on requests.</li>
<li>Check the TV and the computer are on the same network and the TV has a fixed address in your router.</li>
</ul>
<h2>Still stuck</h2>
<p><a href="https://github.com/lmcdonald18/glance-displays/issues">Open an issue</a> with your monitor models, how they are connected and what you expected. "Works on these two monitors over DisplayPort" is useful too.</p>''',
    [('/faq.html', 'FAQ'), ('/help/', 'All guides')])

# ---------------------------------------------------------------- compare
add('/compare/index.html', '/compare/', 'Compare', 'Glance and the alternatives',
    'Honest comparisons between Glance and other display tools: DisplayFusion, Monitor Profile Switcher, DisplayProfileManager, NirSoft, Twinkle Tray, DisplayBuddy, PowerToys, Windows itself, BetterDisplay and Lunar.',
    'Glance is not the only way to do this, and for plenty of people it is not the best. These pages say where each tool is stronger. Facts about other tools come from their own sites as of December 2026. If something is wrong, <a href="https://github.com/lmcdonald18/glance-displays/issues">tell us</a> and we will fix it.',
    section('At a glance', '', table(['', 'Glance', 'DisplayFusion', 'Monitor Profile Switcher', 'DisplayMagician', 'PowerToys Power Display', 'Windows itself'], [
        ['Save whole layouts', YES, YES, YES, YES, NO, NO],
        ['Switch monitor inputs', YES, 'Not as a listed feature', NO, NO, YES, NO],
        ['Knows about KVMs and cables', YES, NO, NO, NO, NO, NO],
        ['Sound output per layout', YES, NO, NO, YES, NO, NO],
        ['TV power over the network', 'Sony only', NO, NO, NO, NO, NO],
        ['Phone remote and API', YES, 'Remote control app', NO, NO, NO, NO],
        ['Window management', NO, YES, NO, NO, 'Other PowerToys do', SOME],
        ['Brightness and colour controls', NO, SOME, NO, NO, YES, SOME],
        ['Mature and widely used', NO, YES, 'Old and quiet', SOME, YES, YES],
        ['Price', 'Free, MIT', 'Free edition, Pro is paid', 'Free, MPL', 'Free, GPL', 'Free, MIT', 'Built in'],
    ]))
    + section('Pick a comparison', '', '<ul class="guides" role="list">' + ''.join(f'<li data-reveal><a href="{h}"><b>{t}</b><span>{d}</span></a></li>' for h, t, d in [
        ('/compare/displayfusion.html', 'Glance vs DisplayFusion', 'The big, mature multi-monitor suite.'),
        ('/compare/monitor-profile-switcher.html', 'Glance vs Monitor Profile Switcher', 'The small tray tool Glance was written to replace.'),
        ('/compare/displaymagician.html', 'Glance vs DisplayMagician', 'Display profiles with game launching.'),
        ('/compare/powertoys.html', 'Glance vs PowerToys Power Display', "Microsoft's own monitor controls."),
        ('/compare/windows.html', 'Glance vs Windows display settings', 'What you get for nothing.'),
        ('/compare/mac-apps.html', 'Glance vs BetterDisplay and Lunar', 'The Mac monitor apps.'),
        ('/compare/display-switch.html', 'Glance vs display-switch', 'A USB switch as a whole-desk KVM.'),
        ('/compare/displayprofilemanager.html', 'Glance vs DisplayProfileManager', 'The closest like-for-like tray tool.'),
        ('/compare/nirsoft.html', "Glance vs NirSoft's tools", 'MultiMonitorTool, ControlMyMonitor and a batch file.'),
        ('/compare/twinkle-tray.html', 'Glance vs Twinkle Tray', 'A brightness tool that can switch inputs too.'),
        ('/compare/displaybuddy.html', 'Glance vs DisplayBuddy', 'A paid monitor control app for Mac and Windows.'),
    ]) + '</ul>')
    + section('Works well with', 'Tools that do a different job and sit happily next to Glance.', items([
        ('Deskflow', 'Shares one keyboard and mouse across computers. Glance moves the screens, Deskflow moves your hands. GPL-2.0, for Windows 10 1809 and later, macOS, Linux and FreeBSD. <a href="https://github.com/deskflow/deskflow">Deskflow on GitHub</a>.'),
        ('Mouse without Borders', "Microsoft's keyboard and mouse sharing tool, now part of PowerToys. Same idea: it handles input devices, Glance handles screens."),
        ('Monitorian', 'A brightness tool for several monitors. Little overlap with Glance, so running both is fine. <a href="https://github.com/emoacht/Monitorian">Monitorian on GitHub</a>.'),
    ])))


def compare(slug, other, desc, lead, rows, them, us, verdict, sources):
    src = ''.join(f'<li><a href="{u}">{l}</a></li>' for l, u in sources)
    body = section('Side by side', '', table(['', 'Glance', other], rows))
    body += section('Where each is stronger', '', items([(f'Pick {other} if', *them), ('Pick Glance if', *us)]))
    body += prose(f'<h2>The short version</h2><p>{verdict}</p><h2>Sources</h2><p>What we say about {other} comes from these pages. Things change, so check them before you decide.</p><ul>{src}</ul>')
    add(f'/compare/{slug}.html', '/compare/', f'Glance vs {other}', f'Glance vs {other}', desc, lead, body, C)


compare('displayfusion', 'DisplayFusion',
    'An honest comparison of Glance and DisplayFusion for saving and switching multi-monitor layouts.',
    'DisplayFusion has been the big multi-monitor suite on Windows for years. Glance does far less, and a few different things.',
    [['Save and switch monitor layouts', YES, 'Yes, monitor profiles'],
     ['Taskbars, window snapping, wallpapers', NO, YES],
     ['Scripting and triggers', 'HTTP API only', 'Yes, extensive'],
     ['Switch monitor inputs over DDC/CI', YES, 'Not listed as a feature'],
     ['Cable map with KVMs', YES, NO],
     ['Sound output per layout', YES, 'Not listed'],
     ['TV power over the network', 'Sony only', NO],
     ['Phone remote', 'Web page on your network', 'Remote control app'],
     ['Platforms', 'Windows, with untested macOS and Linux builds', 'Windows'],
     ['Maturity', 'Early test builds, one developer', 'Mature, long-running commercial product'],
     ['Price', 'Free, open source', 'Free edition, Pro is a one-off licence (about $34 for one person)']],
    ['You want window management, multi-monitor taskbars or wallpapers.', 'You want a mature, supported product with years of polish.', 'You want deep scripting and triggers.'],
    ['Your problem is screens shared between computers, and you want input switching and a cable map.', 'You want a TV or sound to follow the layout.', 'You want something free and open source to poke at.'],
    'If you need window management, DisplayFusion does that and Glance does not try to. If your desk has two computers fighting over the same monitors, Glance is aimed squarely at that. Plenty of people could run both.',
    [('DisplayFusion feature comparison', 'https://www.displayfusion.com/Compare/'), ('DisplayFusion monitor profiles', 'https://www.displayfusion.com/KB/MonitorProfiles'), ('DisplayFusion pricing', 'https://www.displayfusion.com/Purchase/')])

compare('monitor-profile-switcher', 'Monitor Profile Switcher',
    'Glance compared with Monitor Profile Switcher, the small open-source tray tool for saving monitor setups.',
    'Glance started as a replacement for Monitor Profile Switcher, so this one is personal. MPS is small, does one job and does it.',
    [['Save and switch layouts', YES, YES],
     ['Hotkeys', YES, YES],
     ['Refresh rate', YES, 'Not restored, users have asked for it'],
     ['Visual editor for layouts', 'Yes, a map you drag', 'No, it saves what Windows has'],
     ['Switch monitor inputs', YES, NO],
     ['Sound per layout', YES, NO],
     ['Undo a bad layout', 'Asks to keep it, goes back after 15 seconds', NO],
     ['Size', 'A larger app with a window and a tray menu', 'Tiny, tray only'],
     ['Latest release', '0.2.1 test build, December 2026', '0.7.0.0, May 2021, still marked Beta'],
     ['Activity', 'Active, early', 'No release since 2021'],
     ['Reviews', 'Too new to have any', '4.9 out of 5 from 75 reviews on SourceForge'],
     ['Licence', 'MIT', 'MPL 2.0']],
    ['You want the smallest possible tool and your layouts already work.', 'You do not want a window, a map or anything else.'],
    ['You want to see and edit layouts rather than capture them.', 'You share monitors between computers, or want sound to follow.', 'You want an app that is still being worked on.'],
    'If MPS works for you, keep it. People clearly like it, going by its reviews. Some users on its forum report crashes with variable refresh rate and virtual displays, and with no release since 2021 those are unlikely to be fixed. Glance finds your MPS profiles and offers them as scenes, so trying Glance does not mean starting again.',
    [('Monitor Profile Switcher on SourceForge', 'https://sourceforge.net/projects/monitorswitcher/'), ('Monitor Profile Switcher activity', 'https://sourceforge.net/p/monitorswitcher/activity'), ('Monitor Profile Switcher on AlternativeTo', 'https://alternativeto.net/software/monitor-profile-switcher/about')])

compare('displaymagician', 'DisplayMagician',
    'Glance compared with DisplayMagician, the open-source Windows display profile and game shortcut tool.',
    'DisplayMagician saves display profiles too, and adds shortcuts that change the display, start a game and change it back.',
    [['Save and switch layouts', YES, 'Yes, including HDR and wallpaper'],
     ['Start a game with a layout', NO, YES],
     ['Controller buttons', NO, YES],
     ['Switch monitor inputs', YES, NO],
     ['Cable map with KVMs', YES, NO],
     ['TV power over the network', 'Sony only', NO],
     ['Phone remote and API', YES, NO],
     ['Licence', 'MIT', 'GPL 3.0']],
    ['You want a layout that comes and goes with a game.', 'You want HDR or wallpaper saved in the profile.'],
    ['You switch between computers as well as layouts.', 'You want to control it from your phone or another device.'],
    'For a gaming PC where layouts follow games, DisplayMagician fits better. For a desk shared between machines, Glance does.',
    [('DisplayMagician on GitHub', 'https://github.com/terrymacdonald/DisplayMagician'), ('DisplayMagician releases', 'https://github.com/terrymacdonald/DisplayMagician/releases')])

compare('powertoys', 'PowerToys Power Display',
    'Glance compared with Microsoft PowerToys Power Display for monitor input, brightness and power control over DDC/CI.',
    'Power Display arrived in PowerToys 0.99 in 2026. It puts brightness, input and other monitor controls in one flyout. It overlaps with part of Glance.',
    [['Switch monitor inputs over DDC/CI', YES, YES],
     ['Brightness, contrast, colour temperature', NO, YES],
     ['Profiles', 'Whole layouts: position, resolution, which screens are on, sound', 'Brightness, contrast, volume and colour temperature'],
     ['Arrange screens and resolution', YES, 'Rotation only'],
     ['Knows which computer is on which input', YES, NO],
     ['Remote control from a phone', YES, NO],
     ['Made by', 'One person, early', 'Microsoft, part of a widely used toolkit']],
    ['You want brightness and colour controls for all monitors.', 'You already run PowerToys and want one tool fewer.'],
    ['You want saved desk layouts, not just monitor settings.', 'You want inputs named after computers, KVM warnings and remote control.'],
    'They do different halves of the job. Power Display adjusts monitors, Glance arranges desks. Running both is reasonable.',
    [('Power Display documentation', 'https://learn.microsoft.com/windows/powertoys/power-display'), ('PowerToys 0.99 announcement', 'https://devblogs.microsoft.com/commandline/powertoys-0-99-is-here-new-monitor-controls-easier-window-management-and-dock-upgrades/')])

compare('windows', 'Windows display settings',
    'What Windows display settings and Win+P already do for multiple monitors, and what Glance adds.',
    'Windows already handles plenty. Before installing anything, it is worth knowing what you get for free.',
    [['Arrange screens, resolution, scale', YES, YES],
     ['Quick modes with Win+P', 'Scenes cover the same ground', 'Extend, duplicate, one screen'],
     ['Named layouts you can switch between', YES, 'No, Windows remembers some combinations on its own'],
     ['Switch monitor inputs', YES, NO],
     ['Sound per layout', YES, NO],
     ['Remember window positions per screen combination', NO, YES],
     ['Needs installing', YES, 'No, built in']],
    ['You only use Win+P modes, or your layout rarely changes.', 'Windows remembering your setup on its own is enough.'],
    ['You switch between more than a couple of setups.', 'Monitors are shared with another computer, or a TV is involved.'],
    'If Win+P and the odd trip to Settings works for you, you do not need Glance. It is for people who make that trip several times a day.',
    [('How to use multiple monitors in Windows', 'https://support.microsoft.com/windows/how-to-use-multiple-monitors-in-windows-329c6962-5a4d-b481-7baa-bec9671f728a')])

compare('mac-apps', 'BetterDisplay and Lunar',
    'Glance compared with BetterDisplay and Lunar, the macOS monitor control apps.',
    "On a Mac, BetterDisplay and Lunar are mature, well-loved monitor apps. Glance's Mac build has not run on a real Mac yet, so be realistic about this one.",
    [['Runs on macOS', 'Build exists, untested', YES],
     ['Switch monitor inputs over DDC/CI', 'Not on macOS yet', 'Yes, both'],
     ['Brightness, contrast, XDR and HiDPI tricks', NO, 'Yes, both, with differences'],
     ['Saved whole-desk layouts', 'Yes on Windows', 'Partly, depending on the app'],
     ['Windows and Linux too', YES, 'No, Mac only'],
     ['Price', 'Free, MIT', 'Free tiers, Pro around $22 to $23 one-off']],
    ['You are on a Mac. Today these are the better choice, full stop.'],
    ['Your desk has a Windows PC too and you want one app that knows about both.', 'You are happy to help test the Mac build.'],
    'On a Mac, use BetterDisplay or Lunar. Glance may get there, but it is not there yet.',
    [('BetterDisplay on GitHub', 'https://github.com/waydabber/BetterDisplay'), ('BetterDisplay free and Pro features', 'https://github.com/waydabber/BetterDisplay/wiki/List-of-free-and-Pro-features'), ('Lunar', 'https://lunar.fyi')])

compare('display-switch', 'display-switch',
    'Glance compared with display-switch, the open-source tool that turns a USB switch into a full KVM.',
    "display-switch watches for a USB device, such as a cheap USB switch, and changes every monitor's input when it appears or goes. It is a neat trick.",
    [['Trigger', 'Click, shortcut, phone, Stream Deck, API', 'A USB device connecting or disconnecting'],
     ['Switch monitor inputs over DDC/CI', YES, YES],
     ['Save whole layouts', YES, NO],
     ['Interface', 'Tray app with a window', 'Config file, runs in the background'],
     ['Platforms', 'Windows, untested macOS and Linux', 'Windows, macOS, Linux'],
     ['Licence', 'MIT', 'MIT']],
    ['You want one USB switch button to move keyboard, mouse and screens together.', 'You like a config file and no window.'],
    ['You want layouts as well as inputs, and something to click.', 'You want a phone or Stream Deck to do it.'],
    'If a USB switch is already on your desk, display-switch is hard to beat for the input part. Glance covers more of the desk with more moving parts.',
    [('display-switch on GitHub', 'https://github.com/haimgel/display-switch')])


compare('displayprofilemanager', 'DisplayProfileManager',
    'Glance compared with DisplayProfileManager, the open-source Windows tray app for display and audio profiles.',
    'DisplayProfileManager is the closest like-for-like rival: a Windows tray app that saves display profiles, with sound devices included. Some Monitor Profile Switcher users have moved to it.',
    [['Save and switch layouts', YES, YES],
     ['Resolution, refresh rate, per-monitor scaling', YES, YES],
     ['Hotkeys', YES, YES],
     ['Sound output per profile', YES, YES],
     ['Recording device per profile', NO, YES],
     ['Switch monitor inputs', YES, 'Not found'],
     ['TVs and a phone remote', YES, 'Not found'],
     ['Status', 'Active, early', 'On hold, with an active fork'],
     ['Licence', 'MIT', 'MIT (the fork is MIT plus Commons Clause)'],
     ['GitHub stars', 'Few so far', 'About 127']],
    ['You want a small, focused profile tool.', 'You want the recording device to change with the profile too. Glance only does the output.'],
    ['You share monitors between computers and want input switching.', 'You want TVs, a cable map or a phone remote.', 'You want a project that is still being worked on in the original repository.'],
    'For plain display and audio profiles on one PC, DisplayProfileManager does the job and is small. Its README says the project is on hold and points to the fork exytral/DisplayProfileManager. Glance covers more of the desk and is still early.',
    [('DisplayProfileManager on GitHub', 'https://github.com/zac15987/DisplayProfileManager')])

compare('nirsoft', "NirSoft's tools",
    "Glance compared with NirSoft MultiMonitorTool and ControlMyMonitor, the free command-line route to monitor layouts and input switching.",
    'MultiMonitorTool and ControlMyMonitor, plus a batch file, are the classic free do-it-yourself way to do what Glance does. Both are freeware for Windows and still maintained.',
    [['Save and load whole layouts', YES, 'Yes, MultiMonitorTool /SaveConfig and /LoadConfig'],
     ['Enable, disable, primary, orientation, scale, resolution', YES, 'Yes, MultiMonitorTool'],
     ['Monitor power over DDC/CI', YES, 'Yes, MultiMonitorTool'],
     ['Switch monitor inputs', YES, 'Yes, ControlMyMonitor (VCP 60), /SwitchValue to cycle'],
     ['Any VCP code', NO, 'Yes, ControlMyMonitor, from its window or the command line'],
     ['Move windows between monitors', NO, 'Yes, MultiMonitorTool'],
     ['Names instead of VCP numbers', YES, NO],
     ['Cable map with KVMs', YES, NO],
     ['TVs and a phone remote', YES, NO],
     ['Interface', 'One window and a tray menu', 'Small portable tools, command line and simple windows'],
     ['Licence', 'Free, MIT', 'Freeware, may not be sold or bundled']],
    ['You like scripts and want tiny portable tools.', 'You need a VCP code Glance does not expose.', 'You want windows moved between monitors.'],
    ['You want one window, with names instead of VCP numbers.', 'You want cable and KVM awareness, TVs or a phone remote.'],
    'If you are happy writing a batch file, these two tools cover layouts and inputs and have done for years. ControlMyMonitor even has a workaround for monitors that report odd input values. Glance wraps the same ideas in an app, with more around them.',
    [('MultiMonitorTool', 'https://www.nirsoft.net/utils/multi_monitor_tool.html'), ('ControlMyMonitor', 'https://www.nirsoft.net/utils/control_my_monitor.html')])

compare('twinkle-tray', 'Twinkle Tray',
    'Glance compared with Twinkle Tray, the Windows brightness app that can also switch monitor inputs.',
    'Twinkle Tray is mainly a brightness tool for Windows, and a good one. Since version 1.17.1 it can switch monitor inputs from its tray flyout too.',
    [['Brightness over DDC/CI or WMI', NO, YES],
     ['Custom VCP sliders', NO, YES],
     ['Monitor power', YES, YES],
     ['Switch monitor inputs', YES, 'Yes, since 1.17.1'],
     ['Saved layouts, resolution', YES, 'Not found'],
     ['Sound', YES, 'Not found'],
     ['Latest release', '0.2.1 test build, December 2026', '1.17.2, 25 December 2025, with a 1.18.0 beta']],
    ['You want brightness control for every monitor from the tray.', 'You only need the odd input switch alongside that.'],
    ['You want saved desk layouts and sound to follow them.', 'You share monitors between computers and want a cable map.'],
    'Use Twinkle Tray for brightness. If you also switch layouts, run Glance alongside it. They overlap only on input switching.',
    [('Twinkle Tray on GitHub', 'https://github.com/xanderfrangos/twinkle-tray')])

compare('displaybuddy', 'DisplayBuddy',
    'Glance compared with DisplayBuddy, the paid monitor control app for macOS and Windows.',
    'DisplayBuddy is a paid app for Mac and Windows that controls monitors over DDC, switches inputs and has presets with schedules and shortcuts.',
    [['Runs on macOS today', 'Build exists, untested', YES],
     ['DDC control', 'Inputs and power', 'Yes'],
     ['Switch monitor inputs', YES, YES],
     ['Presets with schedules', 'Scenes, no schedules', 'Yes, with shortcuts'],
     ['Whole layouts and resolution', YES, 'Not mentioned on their site'],
     ['Stream Deck', 'Plugin, untested', 'Not mentioned on their site'],
     ['Price', 'Free, MIT', 'Paid, see <a href="https://displaybuddy.app/pricing">their pricing page</a>']],
    ['You want a polished paid app with schedules that works on Mac and Windows today.'],
    ['You want saved desk layouts, not just monitor settings.', 'You want something free and open source.'],
    'If you are on a Mac, or want schedules, DisplayBuddy is the safer bet today. Glance is free and arranges the whole desk, but is early.',
    [('DisplayBuddy', 'https://displaybuddy.app/'), ('DisplayBuddy pricing', 'https://displaybuddy.app/pricing')])


# ---------------------------------------------------------------- faq
def qa(q, *a):
    return '<details><summary>' + q + '</summary><div class="faq-body">' + ''.join(f'<p>{p}</p>' for p in a) + '</div></details>'


def faqs(title, rows, id):
    return section(title, '', '<div class="faq" data-reveal>' + ''.join(qa(*r) for r in rows) + '</div>', id)


add('/faq.html', '/faq.html', 'FAQ', 'Questions and answers',
    'Answers about Glance: price, platforms, privacy, input switching, KVMs, TVs, the phone remote, updates and contributing.',
    'Short answers. The <a href="/help/">guides</a> have the long ones.',
    faqs('The basics', [
        ('Is it really free?', 'Yes. MIT licence, code on GitHub, no paid version, no account.'),
        ('Who makes it?', 'One person with too many monitors, in spare time. That is worth knowing before you rely on it.'),
        ('Which systems does it run on?', 'Windows 10 and 11. It is used every day on Windows 11 and has not been tried on Windows 10.', 'macOS and Linux builds exist and pass their tests, but nobody has run them against real screens yet.'),
        ('Is it finished?', 'No. Releases are test builds. It works on the desk it was built on and is being tried on others.'),
        ('Why is Windows warning me about it?', 'It is not code-signed yet. Signing certificates cost money and are on the list. Choose More info, then Run anyway, or build it yourself from the source.'),
    ], 'basics')
    + faqs('Screens and inputs', [
        ('How is this different from Win+P?', 'Win+P has four modes. Glance saves as many layouts as you want, each with positions, resolutions and sound, and can switch monitor inputs. See <a href="/compare/windows.html">the comparison</a>.'),
        ('Can it switch my monitor between two computers?', 'If the monitor takes commands over its cable (DDC/CI), yes. Most desktop monitors do. Glance tells you if one does not.'),
        ('I use a KVM. Will input switching work?', "Glance cannot press a KVM's button. If you draw the KVM on the cable map, Glance warns that the box picks the computer, so changing the monitor's input may not help. See <a href=\"/help/kvm.html\">the KVM guide</a>."),
        ('Does the other computer need Glance too?', 'Not for switching a monitor away from this one. To switch it back from the other side, or for the two to share what they know, yes.'),
        ('What if a layout leaves me with a black screen?', 'The first time you try a layout, Glance asks whether to keep it. If nobody answers in 15 seconds your screens go back.'),
        ('Does it manage windows?', 'No. It arranges screens, not the windows on them. DisplayFusion or PowerToys FancyZones do that.'),
    ], 'screens')
    + faqs('TVs, sound and remotes', [
        ('Can it turn my TV on?', 'Sony TVs, after a one-time pairing with a PIN. Roku is coded but untested. Other brands, not yet.'),
        ('Can sound follow the layout?', "Yes. Each scene can pick an output. You can also rename outputs, cap their volume and, in the next build, set each app's volume."),
        ('Is the phone remote safe?', 'It is off until you turn it on, only answers devices on your home network, and needs the key in its link. New key cuts everyone off.'),
        ('Does it work with a Stream Deck?', 'There is a plugin. It has not been tested on a real Stream Deck yet.'),
    ], 'remote')
    + faqs('Privacy and updates', [
        ('Does it send anything anywhere?', 'No account, no telemetry. The only request that leaves your network is an optional check on GitHub for new versions.'),
        ('How do updates work?', 'If you let it, Glance checks GitHub, downloads a new version and installs it itself, then restarts. Test builds are not offered automatically.'),
        ('Can I help?', 'Yes. A report of how it behaves on your screens is the most useful thing, good or bad. Code is welcome too, see the <a href="https://github.com/lmcdonald18/glance-displays/blob/main/CONTRIBUTING.md">contributing guide</a>.'),
    ], 'privacy'))
