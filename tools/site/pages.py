"""The words on the extra site pages. build.py turns each entry into a page.

{{fig:NAME}} drops in the drawing and screenshot link for NAME from features.html."""

NAV = [('/features.html', 'Features'), ('/features/remote.html', 'Connect'), ('/help/', 'Help'), ('/compare/', 'Compare'), ('/faq.html', 'FAQ'), ('/#build', 'Download')]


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


NOTE = '<span class="motion-note">A drawing, not a recording.</span>'


def motion(name, alt, links=''):
    """A moving drawing, with its still for people who asked for less motion."""
    return (f'<figure class="feature-media">\n          <div class="motion" data-anim="{name}">\n'
            f'            <img src="/img/anim/{name}-poster.webp" width="1440" height="900" loading="lazy" decoding="async" alt="A drawing. {alt}">\n          </div>\n'
            f'          <p class="motion-bar">{links or NOTE}</p>\n        </figure>')


def shot(name, w, h, alt, note, small=True):
    """A screenshot of the demo desk. Click to see it full size."""
    tall = '' if small else ' shot-tall'
    srcset = f' srcset="/img/{name}-720.webp 720w, /img/{name}.webp {w}w" sizes="(min-width: 980px) 640px, 92vw"' if small else ''
    return (f'<figure class="feature-media">\n          <a class="shot{tall}" href="/img/{name}.webp" data-zoom data-w="{w}" data-h="{h}">\n'
            f'            <img src="/img/{name}.webp"{srcset} width="{w}" height="{h}" loading="lazy" decoding="async" alt="{alt}">\n          </a>\n'
            f'          <p class="motion-bar"><span class="motion-note">{note}</span></p>\n        </figure>')


def story(title, paras, media, flip=False):
    """Like feature(), with a drawing or screenshot of its own."""
    return feature(title, paras, 'x', flip).replace('{{fig:x}}', media)


def zoom(name, w, h, label, alt):
    return f'<a href="/img/{name}.webp" data-zoom data-w="{w}" data-h="{h}" data-alt="{alt}">{label}</a>'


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
        (f'Bring it back', "A small pill by the tray then offers to fetch the rest. Ignore it and nothing happens. Say yes and Glance wakes the TV or switches the monitor's input, then applies the scene again, with a spinner while it works."),
        ('Hold my layout', 'Windows likes to add a screen to the desktop the moment it turns on. With this setting on, Glance puts your scene back.'),
        ('Keep it or go back', 'The first time you switch to a new layout Glance asks whether to keep it. If nobody answers in 15 seconds your screens go back, so a layout that leaves you looking at a black screen undoes itself. Each kept layout is remembered, so it only asks once.'),
    ]))
    + next_links([('/help/first-scene.html', 'Guide: make your first scene'), ('/features/inputs.html', 'Monitor inputs and power'), ('/features/remote.html', 'Linked computers and your phone')]),
    F)

add('/features/inputs.html', '/features.html', 'Monitor inputs and power', 'Monitor inputs and power',
    'Glance can switch a monitor to another computer and turn it off over the display cable, using DDC/CI.',
    'Many monitors take commands over the display cable, a standard called DDC/CI. For those, Glance can press the input button for you, so "send the main monitor to the work laptop" is one click.',
    section('Switching inputs', '', feature('One click, by name', [
        "The tray menu and each monitor's page list its sockets with what is plugged into each, so you pick \"Mac\", not \"DisplayPort 2\". Once the other computer is linked, the menu has one button for it: Send, then Bring back.",
        'Glance reads which input a monitor is on, so it can tell a monitor that is showing another computer from one that is off.'], 'input'))
    + section('What to know', '', items([
        ('It needs DDC/CI', "Most desktop monitors from the last ten years have it, sometimes switched off in the monitor's own menu. TVs and some monitors do not take these commands, and Glance tells you which."),
        ('Some monitors go quiet', 'A monitor only answers while Windows is using it. When it cannot be asked, Glance remembers the last input it reported.'),
        ('KVMs and switch boxes', "If a socket is fed through a KVM or switch box, the box picks the computer, so changing the monitor's input may not get you the one you want. Glance knows this from your cable map and warns you on the monitor's page, in the tray and on the phone."),
        ('Turning monitors off', "Glance can put a monitor to sleep over the same cable. Waking it again usually needs the monitor's own button, because a sleeping monitor stops listening."),
        ('Linked computers help', 'Two linked computers tell each other when a screen changes, so each knows which one a shared monitor is showing. One can also ask the other to hand a monitor back. <a href="/features/remote.html">How linking works</a>.'),
        ('Mac and Linux', 'On a Mac it works with Apple silicon, over DisplayPort and USB-C, but not on Intel Macs. On Linux it goes through ddcutil, which needs access to the i2c devices. If that is missing, the monitor\'s page gives the command to fix it. Linux input switching has not been tried on real monitors yet.'),
    ]))
    + next_links([('/help/switch-monitor.html', 'Guide: send a monitor to another computer'), ('/help/kvm.html', 'Guide: KVMs and switch boxes'), ('/help/troubleshooting.html', 'When a monitor ignores Glance')]),
    F)

add('/features/cables.html', '/features.html', 'Computers and cables', 'Computers and cables',
    'Draw what is plugged into what, switch boxes and KVMs included, so Glance names things properly and knows what it can and cannot switch.',
    "Tell Glance which computer goes into which socket, directly or through a switch box. It works out this computer's own cables from what it can see, and you draw the rest.",
    section('The cable map', '', feature('Drag to draw a cable', [
        'Drag from a computer to a socket to draw a cable. Add a switch box and draw cables in and out of it.',
        'With the wiring known, Glance names things properly ("Work laptop", not "HDMI 2") and tells you which button to press when a screen is on the wrong computer.'], 'cables'))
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
        (f'A chime', 'A short two-note sound when you change the volume, so you can hear the new level.'),
        (f'Per-app volume', 'Optional. Every app making sound gets its own slider and mute, with its icon, in the sidebar, Settings and the tray menu. Windows only.'),
    ]))
    + next_links([('/features/scenes.html', 'Scenes'), ('/features/tvs.html', 'TVs')]),
    F)

add('/features/tvs.html', '/features.html', 'TVs', 'TVs',
    'Glance asks a TV whether it is really on, and after a one-time pairing can switch a Sony TV on, off and to the right HDMI input.',
    'A TV on a long cable is awkward. In standby it still looks connected to Windows, and it ignores the commands monitors take over the cable. So Glance talks to it over your home network instead.',
    section('What works', '', items([
        ('Is it really on', 'Glance asks the TV over your network whether it is on, so a scene can warn you before it starts. Sony TVs today.'),
        (f'Pair once', "Press \"Show a PIN on the TV\" on the TV's page and type the four digits it shows. The TV then takes commands from Glance."),
        (f'On, off and the right input', "After pairing Glance can switch the TV on, switch it off and put it on this computer's HDMI socket. It can also tell when the TV is on but showing something else."),
        (f'Scenes switch it off', 'Choose "On and off" and a scene that leaves the TV out puts it in standby.'),
    ]))
    + section('Honest limits', '', items([
        ('Tested on one TV', 'All of this was tested on one Sony Bravia. Roku is written but untested. LG, Samsung and others are not done yet.'),
        ('Wake-on-LAN was not enough', 'The test TV ignored wake-up packets even with Remote start on, which is why pairing exists.'),
        ('The pass lives on your PC', "The pass the TV hands over is kept in Glance's settings file, and in backups you make. Glance swaps it for a fresh one each time it starts."),
    ]))
    + next_links([('/help/pair-tv.html', 'Guide: pair a Sony TV'), ('/features/scenes.html', 'Scenes')]),
    F)

LINK_ALT = 'Two computers, Home PC and Work laptop, both running Glance. On Home PC, Phone and network is opened at Computers. It finds Work laptop and Pair is pressed. Work laptop shows a six digit PIN, which is typed on Home PC before pressing Link. Each now lists the other in its sidebar under Other computers.'

add('/features/remote.html', '/features/remote.html', 'Link computers and use your phone', 'Your computers and your phone, working together',
    'Link computers running Glance, send a monitor to one and bring it back, control the monitors on another computer, and do it all from your phone.',
    'Link the computers that share your desk. Then hand a monitor from one to the other, switch the screens on a computer you are not sitting at, or do both from your phone. It all stays on your home network. Windows, macOS and Linux link to each other, and you need Glance 0.2.4 or later on each computer.',
    section('What people use it for', '', items([
        ('A work laptop and a home PC', 'Both plugged into the same monitors. Send the big monitor to the laptop at nine and bring it back at five, from either computer.'),
        ('Get the laptop ready first', 'Before you take a monitor back, put the laptop on its own screen from the PC, so its windows are not left on a screen it can no longer see.'),
        ('A PC under the TV', 'Start its Couch scene from your phone on the sofa. The monitors turn off, a paired Sony TV turns on and sound moves to it.'),
        ('A desk with a KVM', 'Glance cannot press the box\'s button, but it knows the box is there and tells you which one to press when a scene needs a screen.'),
        ('One button for everything', 'A Stream Deck key, a Home Assistant automation or a desktop shortcut that runs <code>glance --scene Gaming</code> starts a scene without opening anything.'),
        ('Mixed systems', 'A Windows PC, a Mac and a Linux machine can all be linked. Each shows the others in its menu, with their scenes and monitors.'),
    ]))
    + section('One monitor, two computers', '', story('Send it over, then bring it back', [
        'When a monitor is plugged into two linked computers, the tray menu shows it under Shared monitors. Press <b>Send to Work laptop</b> and Glance changes the monitor\'s input over its own cable. No reaching round the back for the button.',
        'The button then says <b>Bring back</b>. Many monitors stop listening to a computer once they show another one. When that happens, Glance asks the other computer to hand the monitor back.',
        'If neither computer can reach it, Glance tells you, and the monitor\'s own input button still works.',
        'Sockets with no linked computer on them, such as a games console, are in a quiet <b>Other inputs</b> line under the monitor, in the tray menu and on the phone.'],
        motion('together', 'A home PC, a work laptop and one monitor plugged into both. Send to Work laptop is clicked in the tray menu on the home PC. The monitor goes dark, then shows the work laptop, and the button becomes Bring back. A second click asks the work laptop over the home network, and the monitor returns to the home PC.')))
    + section('The other computer, from this one', 'Glance controls the monitors plugged into the other computer. It does not show you its desktop or let you use its apps, so it is not a remote desktop.',
        story('Open it from your tray', [
        'Linked computers are listed at the bottom of the tray menu, each with the scene it is using. Click one and the menu becomes that computer\'s: its scenes, and the monitors it shares.',
        'So you can put the laptop on its own screen before you take the big monitor back, without touching the laptop.'],
        shot('tray-computer', 420, 640, 'The tray menu, open on Work laptop. It lists the scenes At the desk, Both monitors and Just the laptop, then Side monitor with a Bring back button and Tall monitor with Send to Home PC. Open Work laptop is at the bottom.', 'The tray menu on this PC, showing the work laptop.', False), True)
        + story('See how it is set up, and change it', [
        'Every linked computer also has a page in the Glance window. It shows what its monitors, scenes and sound are doing now.',
        'You can change its scenes, monitor names and colours, sound outputs, cables and behaviour there, then press Save. If someone changed the same thing on that computer in the meantime, Glance asks which one to keep.',
        'A few things can only be changed on the computer itself, such as whether Glance starts when you sign in and whether phone control is on.'],
        shot('computer', 1240, 860, 'The page for Work laptop in the Glance window, open at Scenes. A row of its scenes, a map with its two screens, and on the right the name, picture, shortcut and sound of the scene At the desk.', 'The work laptop\'s scenes, opened on this PC.')))
    + section('From the sofa', '', story('All of them on your phone', [
        'Open <b>Phone and network</b> in Glance and scan the code. Your phone opens a page that looks like the tray menu, with your scenes and their pictures, your monitors and the sound. There is no app to install.',
        'Linked computers sit in a row at the top. Tap one to switch its scenes, send its monitors or turn them off. The phone talks to the computer whose code you scanned, and that one passes it on, so it has to be on.'],
        motion('phone', 'A phone shows the Glance page. A tap on Couch switches the desk behind it: the monitors turn off and the TV turns on. A tap on Work laptop at the top shows that computer\'s scenes, and a tap on Just the laptop switches it.',
            zoom('phone', 780, 1688, 'Screenshot of the phone page', 'The phone page. Home PC and Work laptop at the top, five scenes with pictures, then monitors with Send to Work laptop, Bring back and Turn on buttons, then sound sliders.')
            + zoom('code', 1240, 900, 'Where the code is', 'Phone and network in Glance, open at Phone. Phone control is on, a QR code is showing, and below it a list of what a phone with the link can and cannot do. The code in this picture holds a made-up link.'))))
    + walkthrough("""<h2>Link two computers with a PIN</h2>
<ol>
<li>Open Glance on both computers. They need to be on the same home network.</li>
<li>On one, press the phone button at the top of the sidebar, then <b>Computers</b>. Glance looks for the others.</li>
<li>Press <b>Pair</b>. The other computer shows six digits. Type them on the first one and press <b>Link</b>.</li>
<li>Both are linked, each way. Each lists the other under Other computers.</li>
</ol>
<p>The PIN lasts two minutes and five wrong tries cancel it. Until you link a computer, the menus show nothing about other computers.</p>
<p><a href="/help/link-computers.html">The full guide</a> covers what to do when a computer is not found.</p>""", 'link-computers', LINK_ALT)
    + section('What it needs', '', items([
        ('Glance on both computers', 'It has to be running at both ends. A computer that is off or asleep shows as Not reachable.'),
        ('The same home network', 'Glance cannot be reached from outside your home. A VPN or a guest Wi-Fi can also keep two devices apart.'),
        ('Version 0.2.4 on each', 'Scenes and monitors still work with a computer on 0.2.3. For the rest, Glance says to update that computer.'),
        ('A monitor that takes commands', 'It has to accept input changes over its cable (DDC/CI). Most desktop monitors do. TVs do not, so they cannot be sent.'),
        ('A cable from each computer', "Glance changes which input a monitor shows. It cannot send a picture over the network. If a KVM feeds the monitor, the KVM's own button decides."),
        ('On a Mac', 'Linking and scenes work both ways between Windows and a Mac. Switching inputs needs Apple silicon, and the HDMI socket on some Macs does not pass the command on.'),
        ('On Linux', 'If a firewall is on, open TCP port 7420 and UDP port 7421. Phone and network shows the commands for firewalld and ufw. Switching inputs needs <code>ddcutil</code> and access to the i2c devices. The tray menu lists each linked computer with its scenes and monitors.'),
    ]))
    + section('Who can do what', '', items([
        ('It stays at home', 'Glance answers devices on your home network only. There is no account and no cloud service in between.'),
        ('The link is the key', 'Every request needs the key inside the link or the QR code. Anyone who has the link can do what your phone can, so keep both to your own devices. <b>Hide code</b> covers the code while you share your screen.'),
        ('What a phone with the link can do', 'Switch scenes, monitors and sound, see your scene pictures, and read or change the Glance setup. It can also switch the computers linked to that one.'),
        ('What it cannot do', 'See your screens, open your files or control anything outside Glance.'),
        ('Changing your mind', '<b>New key</b> cuts off every phone, Stream Deck and linked computer at once. Unlinking removes the other computer from this one only, so unlink on both.'),
        ('Turning it off', 'Phone control is on when Glance is first installed. Turn it off under Phone and network and Glance refuses everything that asks. The page is plain http, so use it on a network you trust.'),
    ]))
    + section('Stream Deck, Home Assistant and the rest', '', feature('One link for everything', [
        'The Stream Deck plugin has keys for scenes, sending a monitor and turning one off. It has not been tested on a real Stream Deck yet.',
        'Anything that can send a web request can use the same key. <code>GET /api/state</code> lists your scenes and screens, and <code>POST</code> to <code>/api/scene</code>, <code>/api/input</code>, <code>/api/power</code> or <code>/api/sound</code> changes them, on port 7420. The <a href="https://github.com/leemcdonaldbuilds/glance-displays#phone-remote-and-http-api">README</a> has examples.'], 'devices', True))
    + next_links([('/help/link-computers.html', 'Guide: link two computers'), ('/help/phone-remote.html', 'Guide: set up your phone'), ('/help/switch-monitor.html', 'Guide: send a monitor to another computer')]),
    F)

# ---------------------------------------------------------------- help
help_rows = [
    ('/help/install.html', 'Install Glance', 'Download, get past the unsigned warning, and the choices the installer asks.'),
    ('/help/first-scene.html', 'Make your first scene', 'From the "Current" scene to two scenes and a shortcut.'),
    ('/help/switch-monitor.html', 'Send a monitor to another computer', 'Input switching over the display cable, and naming what is on each socket.'),
    ('/help/kvm.html', 'KVMs and switch boxes', 'How to draw a box on the cable map and what Glance can and cannot do with one.'),
    ('/help/pair-tv.html', 'Pair a Sony TV', 'So Glance can switch it on, off and to the right input.'),
    ('/help/phone-remote.html', 'Set up the phone remote', 'Scan the code, add it to your home screen, keep it safe.'),
    ('/help/link-computers.html', 'Link two computers', 'Pair with a PIN, then share monitors and control one from the other.'),
    ('/help/backup.html', 'Back up and move your settings', 'Save everything to a file and bring it back.'),
    ('/help/troubleshooting.html', 'When something does not work', 'A monitor ignores Glance, a black screen, a TV that will not wake.'),
]
problem_rows = [
    ('/guides/windows-moves-when-tv-turns-on.html', 'Windows rearranges my screens when the TV turns on', 'Why it happens, and how to stop it.'),
    ('/guides/switch-monitor-between-pc-and-laptop.html', 'Share a monitor between a PC and a laptop without a KVM', 'Two cables and one input button.'),
    ('/guides/save-monitor-layouts-windows-11.html', 'Save and switch monitor layouts in Windows 11', 'What Windows remembers by itself, and what it does not.'),
]
add('/help/index.html', '/help/', 'Help', 'Help and guides',
    'Short guides for setting up Glance: installing, scenes, input switching, KVMs, TVs, the phone remote and linked computers.',
    'Short guides, one job each. If something here is wrong or missing, <a href="https://github.com/leemcdonaldbuilds/glance-displays/issues">open an issue</a>.',
    section('Guides', '', '<ul class="guides" role="list">' + ''.join(f'<li data-reveal><a href="{h}"><b>{t}</b><span>{d}</span></a></li>' for h, t, d in help_rows) + '</ul>')
    + section('Common screen problems', 'What causes each one, how to fix it with Glance, and what else works.', '<ul class="guides" role="list">' + ''.join(f'<li data-reveal><a href="{h}"><b>{t}</b><span>{d}</span></a></li>' for h, t, d in problem_rows) + '</ul>'))


def guide(path, title, desc, lead, html, nxt, anim=None, alt=''):
    main = walkthrough(html, anim, alt) if anim else prose(html)
    add(path, '/help/', title, title, desc, lead, main + next_links(nxt), H)


guide('/help/install.html', 'Install Glance', 'How to download and install Glance on Windows, macOS and Linux, including the unsigned app warning.',
    'Glance is a small tray app. The installer takes under a minute.',
    '''<h2>Windows</h2>
<ol>
<li><a href="/download/windows">Download the Windows installer</a>.</li>
<li>Run it. Glance is not signed yet, so Windows shows "Windows protected your PC". Choose <b>More info</b>, then <b>Run anyway</b>.</li>
<li>The installer asks two things: whether Glance starts when you sign in, and whether it checks GitHub for new versions. You can change both later in Settings.</li>
<li>Glance opens with a short tour, then finds your screens and makes one scene called <b>Current</b> that matches how they are now.</li>
</ol>
<p>It installs for your user only, into your own app folder, so it does not need an administrator password.</p>
<h2>Updates</h2>
<p>If you let it, Glance checks GitHub for a new release. When there is one, Settings shows it and Glance downloads and installs it itself, then restarts. Test builds marked as pre-releases are not offered automatically.</p>
<h2 id="macos">macOS</h2>
<p><a href="/download/mac">Download the disk image</a>, open it and drag Glance to Applications. It is not signed, so the first time macOS says it cannot be opened. Open System Settings, Privacy &amp; Security, scroll down and choose <b>Open Anyway</b>. The macOS version is in daily use on a Mac with Apple silicon.</p>
<p>To switch a monitor's input from a Mac, connect it by USB-C or DisplayPort. The built-in HDMI socket on the first Apple silicon Macs does not pass the commands on, and neither do many docks and adapters. Input switching is not written for Intel Macs yet. Everything else is built for both.</p>
<h2 id="linux">Linux</h2>
<ol>
<li>Download the file for your system from the <a href="https://github.com/leemcdonaldbuilds/glance-displays/releases">releases page</a>: the <code>.deb</code> for Debian, Ubuntu and Mint (<code>sudo apt install ./Glance_*_amd64.deb</code>), the <code>.rpm</code> for Fedora and openSUSE (<code>sudo dnf install ./Glance-*.x86_64.rpm</code>), or the <code>.AppImage</code> for anything else (<code>chmod +x</code> it, then run it).</li>
<li>Glance drives the display tool your desktop has. GNOME needs nothing extra. KDE Plasma needs <code>kscreen-doctor</code>, X11 desktops such as Cinnamon need <code>xrandr</code>, and Sway or Hyprland need <code>wlr-randr</code>. Sound needs <code>pactl</code>. The packages suggest these. With the AppImage, install them yourself.</li>
<li>For monitor inputs and power, install <code>ddcutil</code>. It needs access to the i2c devices. If it cannot get them, the monitor's page in Glance says why and gives the commands.</li>
<li>For the phone page and linked computers, open TCP port 7420 and UDP port 7421 if a firewall is on. Phone and network shows the commands for firewalld and ufw.</li>
</ol>
<p>The Glance icon sits in the system tray or top bar. Its menu has your scenes, sound, monitors and linked computers, and <b>Quick controls</b> opens the full menu.</p>
<p>GNOME on Wayland does not let apps set their own keyboard shortcuts. Add a shortcut in Settings, Keyboard, that runs <code>glance --scene "Desk"</code> with your scene's name.</p>
<p>The Linux version has been tried on Ubuntu with GNOME, Fedora with KDE Plasma 6 and Linux Mint with Cinnamon, in virtual machines. If you try it on real monitors, the <a href="https://github.com/leemcdonaldbuilds/glance-displays/blob/main/docs/TESTING.md">test guide</a> says what to check.</p>''',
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
<li>In the tray menu, open <b>Other inputs on Right monitor</b> and pick the Mac. The monitor's page lists the same sockets.</li>
</ol>
<h2>Getting it back</h2>
<p>A monitor that is showing another computer often stops answering this one. Glance keeps the last input it saw, so it knows the monitor is away. To bring it back use the tray, the monitor's page, the phone page, or start a scene that needs it and accept the offer to bring it back.</p>
<h2>With Glance on both computers</h2>
<p><a href="/help/link-computers.html">Link the two</a> and the monitor gets a <b>Send to</b> button in the tray menu, which turns into <b>Bring back</b>. If the monitor has stopped answering this computer, Glance asks the other one to hand it back.</p>''',
    [('/help/kvm.html', 'KVMs and switch boxes'), ('/help/troubleshooting.html', 'When a monitor ignores Glance')], anim='switch-monitor',
    alt="In the side monitor's own menu, DDC/CI is turned on. In Glance the Side monitor page lists its sockets: DisplayPort, HDMI 1 and HDMI 2. On Computers and cables a cable is drawn from the Mac to HDMI 1. Then Mac is picked in the tray menu, under Other inputs on Side monitor, and the side monitor shows as away on the Mac.")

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
<p>Only Sony works today. Roku code exists but nobody has tried it. If you have an LG or Samsung and fancy helping, <a href="https://github.com/leemcdonaldbuilds/glance-displays/issues">say so in an issue</a>.</p>''',
    [('/features/tvs.html', 'What Glance does with TVs'), ('/help/troubleshooting.html', 'When something does not work')], anim='pair-tv',
    alt='The TV is switched on. In Glance the pointer opens the Living room TV page and presses Show a PIN on the TV. The TV shows four digits, they are typed into Glance and Pair is pressed. The page says Paired with this TV. HDMI 2 is picked as the socket this computer uses, then Offer to switch it on.')

guide('/help/phone-remote.html', 'Set up the phone remote', 'Open Glance on your phone with a QR code, add it to your home screen and keep the link safe.',
    'The phone remote is a small web page Glance serves on your home network. There is no app to install and no account.',
    """<ol>
<li>Open Glance and press the phone button at the top of the sidebar. This is <b>Phone and network</b>.</li>
<li>Point your phone's camera at the code and open the link. The phone has to be on the same Wi-Fi.</li>
<li>Add the page to your home screen so it opens like an app.</li>
<li>Tap a scene to switch to it. Monitors and sound are further down.</li>
</ol>
<p>No camera to hand? <b>Copy link</b> gives you the same link to send to the phone. If the page does not open, check that Phone control is <b>On</b>, and that Windows lets Glance use private networks. It asks the first time.</p>
<h2>Your other computers</h2>
<p>Once you <a href="/help/link-computers.html">link another computer</a>, it appears in a row at the top of the page. Tap it to switch its scenes and monitors from the same phone.</p>
<h2>Keeping it safe</h2>
<ul>
<li>The code and the link contain a key. Anyone who has either, on your network, can switch your screens and change your Glance setup. Keep them to your own devices and out of screenshots.</li>
<li><b>New key</b> cuts off every phone, Stream Deck and linked computer at once. Scan the new code, and pair your computers again.</li>
<li>Glance only answers devices on private home addresses. Do not forward port 7420 on your router.</li>
</ul>""",
    [('/features/remote.html', 'What your phone and linked computers can do'), ('/help/link-computers.html', 'Link two computers')], anim='phone-remote',
    alt="In Glance the phone button at the top of the sidebar opens Phone and network, which shows a QR code. A phone points its camera at the code and opens the link, and the page lists the scenes with their pictures. The page is added to the phone's home screen. Opened from there, a tap on Couch switches the desk: the monitors go off and the TV comes on.")

guide('/help/link-computers.html', 'Link two computers', 'Pair two computers running Glance with a PIN, then send monitors between them and control one from the other.',
    'Two computers that share a desk can each run Glance and talk to each other.',
    """<ol>
<li>Install Glance on both computers and open it. Use 0.2.4 or later on both.</li>
<li>On one, press the phone button at the top of the sidebar, then <b>Computers</b>. Glance looks for others on your network.</li>
<li>Press <b>Pair</b> next to the other computer. It shows a six digit PIN. Type it on the first one and press <b>Link</b>.</li>
<li>Each computer now shows the other in its sidebar and in its tray menu, under Other computers.</li>
</ol>
<h2>If it is not found</h2>
<ul>
<li>Check Glance is open on the other computer, with Phone control on, and that both are on the same network. Then press <b>Look again</b>.</li>
<li>The first time, Windows or macOS may ask whether Glance can use the local network. Say yes on both.</li>
<li>Still nothing? Press <b>Copy link</b> under Phone on the other computer, and paste it here under <b>Not found? Paste its link instead</b>. That links one way, so do it on both.</li>
</ul>
<h2>Say what is plugged in where</h2>
<p>Open <b>Computers and cables</b> and draw a cable from the other computer to the monitor you share. Glance then knows which input to use when you send it.</p>
<h2>What linking gives you</h2>
<ul>
<li>A <b>Send to</b> button beside each shared monitor, and <b>Bring back</b> once it has gone.</li>
<li>The other computer's scenes and monitors in your tray menu.</li>
<li>A page for the other computer in the Glance window, where you can change its setup.</li>
<li>Both computers on your phone.</li>
</ul>
<h2>Unlinking</h2>
<p>Unlink on both computers. Doing it on one only removes the other from that one's list.</p>""",
    [('/features/remote.html', 'What linked computers can do'), ('/help/switch-monitor.html', 'Send a monitor to another computer'), ('/help/phone-remote.html', 'Set up the phone remote')], anim='link-computers',
    alt=LINK_ALT)

guide('/help/backup.html', 'Back up and move your settings', 'Save every Glance setting to a file, restore it, or start fresh to try the setup again.',
    "All of Glance's settings live in one file. You can save a copy whenever you like.",
    '''<ol>
<li>Open Settings, then Backups.</li>
<li>Press <b>Save backup</b>. Glance saves a file to Documents\\Glance backups.</li>
<li>To restore, pick a backup from the list. Glance saves the current settings first, so you can undo a restore.</li>
</ol>
<p><b>Start fresh</b> also saves a backup first, then runs the tour again. Handy for trying a new desk layout without losing the old one.</p>
<p>Backups include the keys to linked computers and a paired TV's pass. Treat the file like a key.</p>''',
    [('/help/first-scene.html', 'Make your first scene')], anim='backup',
    alt='In Glance Settings the Backups tab is opened and Save backup is pressed. A new file appears in the Glance backups folder in Documents and at the top of Your backups. Then Restore is pressed on an older backup and Replace my setup confirms it. Glance first saves the current setup, listed as Saved before a restore.')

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
<p>Glance only knows what the monitor last told it. If you change the input with the monitor's own buttons while Windows is not using it, Glance cannot see that. <a href="/help/link-computers.html">Linking the two computers</a> fixes most of these.</p>
<h2>The TV will not wake</h2>
<ul>
<li>Pair it first. Unpaired Sony TVs refuse power-on requests.</li>
<li>Check the TV and the computer are on the same network and the TV has a fixed address in your router.</li>
</ul>
<h2>Still stuck</h2>
<p><a href="https://github.com/leemcdonaldbuilds/glance-displays/issues">Open an issue</a> with your monitor models, how they are connected and what you expected. "Works on these two monitors over DisplayPort" is useful too.</p>''',
    [('/faq.html', 'FAQ'), ('/help/', 'All guides')])

# ---------------------------------------------------------------- compare
add('/compare/index.html', '/compare/', 'Compare', 'Glance and the alternatives',
    'Honest comparisons between Glance and other display tools: DisplayFusion, Monitor Profile Switcher, DisplayProfileManager, NirSoft, Twinkle Tray, DisplayBuddy, PowerToys, Windows itself, BetterDisplay and Lunar.',
    'Glance is not the only way to do this, and for plenty of people it is not the best. These pages say where each tool is stronger. Facts about other tools come from their own sites as of December 2026. If something is wrong, <a href="https://github.com/leemcdonaldbuilds/glance-displays/issues">tell us</a> and we will fix it.',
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
     ['Platforms', 'Windows and macOS, and Linux tried in virtual machines', 'Windows'],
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
     ['Latest release', '0.2.2 test build, December 2026', '0.7.0.0, May 2021, still marked Beta'],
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
    "On a Mac, BetterDisplay and Lunar are mature, well-loved monitor apps. Glance's Mac build is in daily use, but by one person on one Mac, so be realistic about this one.",
    [['Runs on macOS', 'Yes, in daily use on one Mac', YES],
     ['Switch monitor inputs over DDC/CI', 'On Apple silicon, over DisplayPort and USB-C', 'Yes, both'],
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
     ['Platforms', 'Windows, macOS, Linux in virtual machines so far', 'Windows, macOS, Linux'],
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
     ['Latest release', '0.2.2 test build, December 2026', '1.17.2, 25 December 2025, with a 1.18.0 beta']],
    ['You want brightness control for every monitor from the tray.', 'You only need the odd input switch alongside that.'],
    ['You want saved desk layouts and sound to follow them.', 'You share monitors between computers and want a cable map.'],
    'Use Twinkle Tray for brightness. If you also switch layouts, run Glance alongside it. They overlap only on input switching.',
    [('Twinkle Tray on GitHub', 'https://github.com/xanderfrangos/twinkle-tray')])

compare('displaybuddy', 'DisplayBuddy',
    'Glance compared with DisplayBuddy, the paid monitor control app for macOS and Windows.',
    'DisplayBuddy is a paid app for Mac and Windows that controls monitors over DDC, switches inputs and has presets with schedules and shortcuts.',
    [['Runs on macOS today', 'Yes, in daily use on one Mac', YES],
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
        ('Which systems does it run on?', 'Windows 10 and 11. It is used every day on Windows 11 and has not been tried on Windows 10.', 'The macOS version is used every day on a Mac with Apple silicon, and has not been tried on an Intel Mac. The Linux version is new in 0.3 and has run in virtual machines, not yet on real monitors.'),
        ('Is it finished?', 'No. Releases are test builds. It works on the desk it was built on and is being tried on others.'),
        ('Why is Windows warning me about it?', 'It is not code-signed yet. Signing certificates cost money and are on the list. Choose More info, then Run anyway, or build it yourself from the source.'),
    ], 'basics')
    + faqs('Screens and inputs', [
        ('How is this different from Win+P?', 'Win+P has four modes. Glance saves as many layouts as you want, each with positions, resolutions and sound, and can switch monitor inputs. See <a href="/compare/windows.html">the comparison</a>.'),
        ('Can it switch my monitor between two computers?', 'If the monitor takes commands over its cable (DDC/CI), yes. Most desktop monitors do. Glance tells you if one does not.'),
        ('I use a KVM. Will input switching work?', "Glance cannot press a KVM's button. If you draw the KVM on the cable map, Glance warns that the box picks the computer, so changing the monitor's input may not help. See <a href=\"/help/kvm.html\">the KVM guide</a>."),
        ('Does the other computer need Glance too?', 'Not for sending a monitor to it. But some monitors stop answering this computer once they show another one, and then only Glance on the other computer can hand it back. To control one computer from the other you need Glance on both. See <a href="/features/remote.html">linked computers</a>.'),
        ('What if a layout leaves me with a black screen?', 'The first time you try a layout, Glance asks whether to keep it. If nobody answers in 15 seconds your screens go back.'),
        ('Does it manage windows?', 'No. It arranges screens, not the windows on them. DisplayFusion or PowerToys FancyZones do that.'),
    ], 'screens')
    + faqs('TVs, sound and remotes', [
        ('Can it turn my TV on?', 'Sony TVs, after a one-time pairing with a PIN. Roku is coded but untested. Other brands, not yet.'),
        ('Can sound follow the layout?', "Yes. Each scene can pick an output. You can also rename outputs, cap their volume and set each app's volume."),
        ('Is the phone remote safe?', 'It only answers devices on your home network, and every request needs the key in its link. Anyone with the link has the same access as your phone, so keep it to yourself. New key cuts everyone off. Do not forward port 7420 on your router. Phone control is on when Glance is first installed, and you can turn it off under Phone and network.'),
        ('Can I control one computer from another?', 'Its scenes, monitors, sound and Glance setup, yes, once the two are linked. Glance does not show you the other computer\'s desktop. See <a href="/features/remote.html">linked computers and your phone</a>.'),
        ('Can I use it away from home?', 'No. Glance only answers devices on your home network.'),
        ('Does it work with a Stream Deck?', 'There is a plugin. It has not been tested on a real Stream Deck yet.'),
    ], 'remote')
    + faqs('Privacy and updates', [
        ('Does it send anything anywhere?', 'No account, no telemetry. The only request that leaves your network is an optional check on GitHub for new versions.'),
        ('How do updates work?', 'If you let it, Glance checks GitHub, downloads a new version and installs it itself, then restarts. Test builds are not offered automatically.'),
        ('Can I help?', 'Yes. A report of how it behaves on your screens is the most useful thing, good or bad. Code is welcome too, see the <a href="https://github.com/leemcdonaldbuilds/glance-displays/blob/main/CONTRIBUTING.md">contributing guide</a>.'),
    ], 'privacy')
    + faqs('Linux', [
        ('Which desktops does it work on?', 'It has been tried on GNOME and KDE Plasma 6 under Wayland, and on Cinnamon under X11. Other X11 desktops use the same <code>xrandr</code> code. Sway and Hyprland are written for, through <code>wlr-randr</code>, but untried.'),
        ('Which package do I want?', 'The <code>.deb</code> for Debian, Ubuntu and Mint, the <code>.rpm</code> for Fedora and openSUSE, and the AppImage for anything else, Arch included. An AUR package is planned. The AppImage updates itself. The packages update the way you installed them.'),
        ('Why do my keyboard shortcuts not work on Wayland?', 'Wayland leaves global shortcuts to the desktop, and GNOME does not give them to apps. Add a shortcut in your desktop\'s keyboard settings that runs <code>glance --scene "Desk"</code>. If Glance is already running, it switches scene without opening a second copy.'),
        ('Input switching says something is missing', 'Glance uses <code>ddcutil</code>, which needs the i2c-dev module and permission to use the i2c devices. The monitor\'s page names what is missing and gives the commands for your system.'),
        ('Linked computers cannot find this one', 'Open TCP port 7420 and UDP port 7421 in your firewall. Phone and network shows the commands for firewalld and ufw.'),
    ], 'linux'))


add('/privacy.html', '', 'Privacy', 'Privacy',
    'What Glance and this website store, what they send, and how to turn each part off.',
    'Glance has no account, no telemetry and no server of its own.',
    prose("""<h2>The app</h2>
<p>Your scenes, settings, cable map and linked computers are saved on your own computer, with a log of what Glance did to your screens. Nobody else gets a copy unless you link another computer or share a link yourself.</p>
<p>Glance uses the network for these things.</p>
<ul>
<li><b>New versions.</b> Glance asks GitHub whether there is a newer release, when it starts and once a day. If you let it update, it downloads the new version from GitHub too. GitHub sees your IP address, as any site does. Glance sends nothing about you or your screens. Turn it off under New versions in Settings.</li>
<li><b>Your phone and linked computers.</b> Glance runs a page on port 7420 for devices on your home network. Controlling anything needs the key in its link. Linking a computer uses a PIN shown on the screen. Glance also answers searches from the same network with this computer's name, on port 7421. Turn it off under Phone and network.</li>
<li><b>TVs.</b> Glance asks TVs on your home network whether they are on. You can turn this off in Settings.</li>
</ul>
<h2>This website</h2>
<p>There are no analytics, adverts or forms here, and our pages set no cookies. If you press the light or dark button, your browser remembers the choice. It is not sent to us.</p>
<p>Netlify hosts the site and adds a small script of its own to each page. Like any web host, it receives your IP address and the page you asked for. See <a href="https://www.netlify.com/privacy/">Netlify's privacy policy</a>.</p>
<p>The download buttons take you to GitHub, which counts how many times each file is downloaded. We see the totals, not who downloaded. See <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub's privacy statement</a>.</p>
<p>Last changed on 23 December 2026.</p>"""))


# Answers to common screen problems. A short answer first, then Glance, then the other ways.
def pitch(title, text, points):
    """The Glance box near the top of an article: what it does about this problem, and the download."""
    li = ''.join(f'<li>{p}</li>' for p in points)
    return (f'<aside class="pitch" aria-label="Glance">\n<h2>{title}</h2>\n<p>{text}</p>\n<ul>{li}</ul>\n'
            '<p class="pitch-go"><a class="btn btn-primary" href="/download/windows" data-download><span data-download-label>Download for Windows</span></a> <a href="/">See Glance in action</a></p>\n</aside>')


def picture(name, w, h, alt, caption):
    """A real screenshot inside an article. Click to see it full size."""
    return (f'<figure class="prose-shot"><a href="/img/{name}.webp" data-zoom data-w="{w}" data-h="{h}"><img src="/img/{name}.webp" width="{w}" height="{h}" loading="lazy" decoding="async" alt="{alt}"></a>'
            f'<figcaption>{caption}</figcaption></figure>')


def problem(slug, title, desc, lead, html, nxt):
    add(f'/guides/{slug}.html', '', title, title, desc, lead, prose(html) + next_links(nxt), H)


GLANCE = '<a href="/">Glance</a>'

problem('windows-moves-when-tv-turns-on', 'Windows rearranges my screens when the TV turns on',
    'Why turning on a TV moves your windows and screens in Windows 11, how to keep one layout, and how to switch to the TV when you want it.',
    'A TV plugged into a PC is another monitor as far as Windows is concerned. When it turns on, Windows may add it to your desktop. You can stop that, and still have the TV ready for film night.',
    pitch('Keep your desk as it is, and the TV one click away',
        f'{GLANCE} is a free, open-source app that saves your screens as scenes. Make one for the desk and one for the TV.',
        ['<b>Hold my layout</b> puts your desk back if Windows adds the TV by itself.',
         'Pick the TV scene from the tray, with a shortcut or <a href="/features/remote.html">from your phone on the sofa</a>.',
         'The <a href="/features/sound.html">sound moves to the TV</a> with the picture, and back again after.',
         'It can turn a <a href="/help/pair-tv.html">paired Sony TV</a> on and off too.'])
    + """<h2>Why it happens</h2>
<p>Windows remembers a layout for each set of screens it has seen. When the TV turns on, the set changes, so Windows changes to the layout it has for that set. The desktop stretches onto the TV, windows can move, and sound may move too. Some TVs do this again when they turn off.</p>
<h2>Fix it with Glance</h2>
<ol>
<li><a href="/help/install.html">Install Glance</a> and save your desk as a scene with the TV off.</li>
<li>Make a second scene with the TV on, and choose the TV as its sound output.</li>
<li>Turn on <b>Hold my layout</b>. If Windows adds the TV to the desktop, Glance puts your scene back.</li>
<li>When you want the TV, pick its scene. One click brings the desk back.</li>
</ol>
"""
    + picture('scene-settings', 1240, 812, 'A scene that uses only the TV, with the TV selected. The right panel sets it to 3840 by 2160 at 120 Hz for this scene.', 'A scene that uses only the TV. The desk keeps its own scene.')
    + """
<h2>What you can do in Windows alone</h2>
<ul>
<li>With the TV on, open <b>Settings</b>, <b>System</b>, <b>Display</b>. Pick the TV, and in the list that says "Extend these displays" choose <b>Disconnect this display</b>. Windows should remember that for this set of screens. The catch is a trip back to Settings each time you do want the TV.</li>
<li>On the same page open <b>Multiple displays</b> and tick <b>Remember window locations based on monitor connection</b>. Keep this on with Glance as well, because Glance arranges screens and leaves individual windows to Windows.</li>
<li>If you rarely use the TV with the PC, unplug its cable. That always works, until film night.</li>
</ul>""",
    [('/help/first-scene.html', 'Make your first scene'), ('/features/tvs.html', 'TVs'), ('/features/sound.html', 'Sound')])

problem('switch-monitor-between-pc-and-laptop', 'Share a monitor between a PC and a laptop without a KVM',
    'Use one monitor with a desktop PC and a laptop. Plug both in, then switch the input from the tray, a phone or the monitor itself.',
    'Most monitors have more than one socket. Plug each computer into its own, and switching is a matter of changing the input. Software can press that button for you.',
    pitch('Send a monitor to the other computer in one click',
        f'{GLANCE} is a free, open-source app for Windows, macOS and Linux. It changes the input over the display cable you already have.',
        ['Pick the computer by name, such as "Work laptop". No socket numbers to remember.',
         '<b>Send to</b> and <b>Bring back</b> sit in the tray menu and <a href="/features/remote.html">on your phone</a>.',
         'Linked computers tell each other which one has the monitor, and can hand it back.',
         'It saves the <a href="/features/scenes.html">whole layout and the sound</a> as well, so your other screens can change with it.'])
    + """<h2>What you need</h2>
<ul>
<li>A monitor with a free socket for each computer, for example DisplayPort for the PC and HDMI or USB-C for the laptop.</li>
<li>One cable from each computer to the monitor. No box in between.</li>
<li>A monitor that takes input commands over the cable, a standard called DDC/CI. Many do, and Glance tells you if yours does not.</li>
</ul>
<h2>Set it up with Glance</h2>
<ol>
<li>Check DDC/CI is on in the monitor's own menu.</li>
<li><a href="/help/install.html">Install Glance</a> on both computers and <a href="/help/link-computers.html">link them</a> with a PIN.</li>
<li>In the tray menu, press <b>Send to</b> on the monitor. It turns into <b>Bring back</b>.</li>
</ol>
"""
    + picture('tray-menu', 480, 1060, 'The tray menu: five scenes with pictures and shortcuts, two sound outputs with volume sliders, a volume for each app, two shared monitors with Send to Work laptop buttons, and three linked computers.', 'Each shared monitor has its own button in the tray menu.')
    + """
<p>Glance on one computer is enough to send a monitor away. Having it on both makes getting it back more reliable, because some monitors stop listening to a computer they are not showing.</p>
<h2>Other ways to switch</h2>
<ul>
<li><b>The monitor's own buttons.</b> Free and always works. It gets tiresome if you do it several times a day.</li>
<li><b>Automatic input.</b> Many monitors can jump to whichever computer wakes up. It suits people who only have one computer on at a time.</li>
<li><b>Other free tools.</b> <a href="/compare/display-switch.html">display-switch</a> changes the input when a USB switch is pressed, from a config file. <a href="/compare/nirsoft.html">ControlMyMonitor</a> does it by code number, for people who like scripts. Neither one saves your layout.</li>
</ul>
<h2>When you do want a KVM</h2>
<ul>
<li>You want one keyboard and mouse to move with the screen. Glance only moves the screen. A keyboard that pairs with two computers, or software such as <a href="https://github.com/deskflow/deskflow">Deskflow</a>, covers that without a box.</li>
<li>Your monitor has one socket, or ignores input commands. TVs usually do, and so do some monitors, docks and adapters.</li>
<li>One computer is an Intel Mac. Glance cannot switch inputs from those yet.</li>
</ul>""",
    [('/help/switch-monitor.html', 'Send a monitor to another computer'), ('/help/kvm.html', 'KVMs and switch boxes'), ('/help/troubleshooting.html', 'When a monitor ignores Glance')])

problem('save-monitor-layouts-windows-11', 'Save and switch monitor layouts in Windows 11',
    'Windows 11 cannot name and switch monitor layouts. Save yours with Glance, free, and see how it compares with the other tools.',
    'Windows 11 has no save button for a monitor layout, and no way to switch between two for the same screens. A small free app adds both.',
    pitch('Save each layout once, then switch in one click',
        f'{GLANCE} is a free, open-source app that saves your screens as scenes. A scene also holds things a layout alone does not.',
        ['Which screens are on, where they sit, their resolution, refresh rate and scale.',
         'The <a href="/features/sound.html">sound output</a>, so the TV scene plays through the TV.',
         'Switch from the tray, with a shortcut or <a href="/features/remote.html">from your phone</a>.',
         '<a href="/features/inputs.html">Send a monitor to another computer</a> from the same menu.',
         'A new layout goes back by itself after 15 seconds unless you keep it, so a black screen fixes itself.'])
    + """<h2>Save a layout with Glance</h2>
<ol>
<li><a href="/help/install.html">Install Glance</a>. It saves the way your screens are now as your first scene.</li>
<li>Press <b>New scene from this one</b>, turn screens on or off, drag them into place, and give it a name and a shortcut.</li>
<li>Switch from the tray, with the shortcut or on your phone.</li>
</ol>
"""
    + picture('hero-dark', 1240, 812, 'The Glance window. Scenes on the left, a map of the displays in the middle, and the settings of the open scene on the right.', 'Drag the screens on a map, then name the scene and give it a shortcut.')
    + """
<h2>How the free tools compare</h2>
"""
    + table(['', 'Glance', 'Monitor Profile Switcher', 'DisplayProfileManager', 'DisplayMagician'], [
        ['Save and switch layouts', YES, YES, YES, YES],
        ['Switch monitor inputs', YES, NO, 'Not found', NO],
        ['Phone remote', YES, NO, 'Not found', NO],
        ['Runs on', 'Windows, macOS, Linux', 'Windows', 'Windows', 'Windows']])
    + """
<p>If you use <a href="/compare/monitor-profile-switcher.html">Monitor Profile Switcher</a> already, Glance finds your profiles and offers them as scenes. <a href="/compare/displaymagician.html">DisplayMagician</a> is the better pick if you want a layout to follow a game. <a href="/compare/displayprofilemanager.html">DisplayProfileManager</a> is small and also sets the recording device.</p>
<p>Glance is young. It is in daily use on Windows 11 and on a Mac, and has only been tried in virtual machines on Linux.</p>
<h2>What Windows does by itself</h2>
<ul>
<li><b>It remembers a layout for each set of screens.</b> Dock the same laptop at the same desk and the arrangement should come back.</li>
<li><b>It can put windows back too.</b> In <b>Settings</b>, <b>System</b>, <b>Display</b>, open <b>Multiple displays</b> and tick <b>Remember window locations based on monitor connection</b>. This works alongside Glance.</li>
<li><b>Windows key + P switches between four modes:</b> PC screen only, Duplicate, Extend and Second screen only.</li>
</ul>
<p>It stops when you want two layouts for the same screens. With three plugged in, "all three" and "just the middle one" means a trip to Settings each time, and the sound is a separate setting.</p>""",
    [('/help/first-scene.html', 'Make your first scene'), ('/compare/windows.html', 'Glance and Windows display settings'), ('/compare/', 'All the comparisons')])


# Newest first. Add an entry for each release (docs/RELEASING.md).
RELEASES = [
    ('0.3.0', '23 December 2026', 'Linux', [
        'Glance runs on Linux. It has been tried on GNOME, KDE Plasma and Cinnamon in virtual machines, not yet on real monitors.',
        '<code>glance --scene "Desk"</code> starts a scene from a script or a desktop shortcut.',
        'If the "keep or go back" question cannot cover the screens, the main window asks instead.']),
    ('0.2.4', '23 December 2026', 'Moving monitors between computers', [
        'Bring back sits next to Send in the tray menu, so you can fetch a monitor you sent to another computer.',
        'A linked computer has its own menu for its scenes, monitors and sound, and a page to change its setup from yours.',
        'The phone page looks like the tray menu and shows every linked computer. Scan a code to open it, already paired.',
        'Paired phones and linked computers can do more than before without asking again. To remove one, make a new key in Phone and network.']),
    ('0.2.3', '22 December 2026', 'Better on a Mac', [
        'Glance reads and switches monitor inputs on Macs with Apple silicon.',
        'On a Mac it has its own menu bar icon, and the Dock icon shows only while the window is open.',
        'A scene started from your phone or another computer fetches the screens it needs without asking.',
        'A monitor\'s page lists the sockets with a computer on them first.']),
    ('0.2.2', '22 December 2026', 'Sony TVs and volume for each app', [
        'Pair a Sony TV with its PIN, and Glance can turn it on, off and to this computer\'s input. Tested on one Bravia.',
        'If a scene needs a screen that is off or showing another computer, Glance offers to bring it back.',
        'A volume slider for each app, on Windows. It is off until you turn it on.',
        'Updates install from inside the app.']),
    ('0.2.1', '20 December 2026', 'Linked computers', [
        'Link two computers on the same network with a PIN, and each can switch the other\'s scenes.',
        'Back up your settings to a file, restore them, or start fresh.',
        'Rename sound outputs and give each a loudest level.']),
    ('0.2.0', '20 December 2026', 'The first test release', [
        'Scenes for your screens, switched from the tray, a shortcut or a phone.',
        'Monitor inputs and power, where the monitor supports it.',
        'Every new layout asks whether to keep it, and goes back if nobody answers.']),
]
GH_REL = 'https://github.com/leemcdonaldbuilds/glance-displays/releases'
add('/whats-new.html', '', "What's new", "What's new in Glance",
    'What changed in each version of Glance, newest first, with links to the full notes.',
    f'Every version, newest first. The full notes and older downloads are on <a href="{GH_REL}">GitHub</a>.',
    prose('\n'.join(f'<h2 id="v{v.replace(".", "-")}">{v}: {name}</h2>\n<p>{when}. <a href="{GH_REL}/tag/v{v}">Full notes for {v}</a></p>\n<ul>' + ''.join(f'<li>{x}</li>' for x in rows) + '</ul>' for v, when, name, rows in RELEASES)))
