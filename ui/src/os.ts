// Which system Glance is running on, so its words and icons can fit it.
// ?os=mac (or windows, linux) in the address is for looking at another system's version in a browser.
const asked = new URLSearchParams(location.search).get('os');
export const OS: 'windows' | 'mac' | 'linux' =
  asked === 'windows' || asked === 'mac' || asked === 'linux' ? asked
  : /Windows/i.test(navigator.userAgent) ? 'windows'
  : /Mac/i.test(navigator.userAgent) ? 'mac'
  : 'linux';
document.documentElement.dataset.os = OS;

// Words that differ between systems. The Windows wording is the original; the others stand in for it.

/** "PC", "Mac" or "computer", as in "this PC". Nobody calls their Linux machine a PC. */
export const PC = OS === 'mac' ? 'Mac' : OS === 'linux' ? 'computer' : 'PC';
/** What this computer is called wherever computers are listed. */
export const SELF = `This ${PC}`;
/** The system's name in the middle of a sentence, and at the start of one. On Linux it is the
 *  desktop (GNOME, KDE Plasma and so on) that arranges the screens. */
export const SYSTEM = OS === 'windows' ? 'Windows' : OS === 'mac' ? 'macOS' : 'your desktop';
export const SYSTEM_FIRST = OS === 'linux' ? 'Your desktop' : SYSTEM;
/** Where the Glance icon lives, and the menu that opens from it. */
export const TRAY = OS === 'mac' ? 'menu bar' : 'tray';
export const TRAY_MENU = OS === 'mac' ? 'Glance menu' : 'tray menu';
export const WHERE_GLANCE_IS = OS === 'mac' ? 'Glance is in the menu bar whenever you need it.' : 'Glance is in the tray by the clock whenever you need it.';
/** What the system may ask the first time the phone remote is used. */
export const NETWORK_ASK = OS === 'windows' ? 'Windows may ask once to allow Glance through its firewall on private networks.'
  : OS === 'mac' ? 'macOS may ask once to let Glance find devices on your local network. If its firewall is on, it also asks whether to accept incoming connections.'
  : 'If a firewall is on, TCP port 7420 and UDP port 7421 have to be opened by hand.';
export const NETWORK_ASK_EACH = OS === 'windows' ? 'The first time, Windows may ask to let Glance through the firewall on each one.' : OS === 'linux' ? 'The first time, each computer may ask to let Glance use the network. On one running Linux, its firewall has to let in TCP port 7420 and UDP port 7421.' : 'The first time, each computer may ask to let Glance use the network.';

/** A shortcut as this system writes it. They are stored the Windows way, "Ctrl + Alt + 1", which
 *  is also what registers them. A Mac shows the same keys as symbols with nothing between: ⌃⌥1. */
export function keys(hotkey: string, os: string = OS): string {
  if (os !== 'mac') return hotkey;
  const sign: Record<string, string> = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Cmd: '⌘' };
  return hotkey.split(' + ').map(k => sign[k] ?? k).join('');
}
