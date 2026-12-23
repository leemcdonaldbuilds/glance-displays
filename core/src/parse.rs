//! Reading what command line tools print, and writing the arguments they want back.
//!
//! Nothing in here touches the system, so it compiles and is tested on every OS. The Linux
//! code runs `xrandr`, `wlr-randr`, `kscreen-doctor`, `gdbus`, `ddcutil` and `pactl`, and this
//! is where their text is turned into something the rest of Glance understands.
#![allow(dead_code)] // only Linux uses most of this, but it is built everywhere so it can be tested everywhere

use std::collections::HashMap;

/// What a monitor says about itself in its EDID block.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Edid {
    /// Three letter maker code, for example "DEL".
    pub maker: String,
    /// The maker code as the two raw bytes, read the way Windows reports it.
    pub manufacturer_id: u16,
    pub product: u16,
    /// 0 when the monitor has none.
    pub serial: u32,
    pub name: Option<String>,
}

/// One resolution and refresh rate an output offers.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct OutMode {
    /// What the tool wants to be told to choose this mode.
    pub id: String,
    pub width: u32,
    pub height: u32,
    pub hz: f64,
    pub current: bool,
    pub preferred: bool,
    /// Scales this mode may be shown at. Only GNOME says.
    pub scales: Vec<f64>,
    pub preferred_scale: Option<f64>,
}

/// One video connector and what is plugged into it, as any of the Linux tools describe it.
#[derive(Debug, Clone, PartialEq)]
pub struct Output {
    /// Connector name, for example "DP-1".
    pub name: String,
    pub connected: bool,
    /// Part of the desktop right now.
    pub enabled: bool,
    pub primary: bool,
    pub x: i32,
    pub y: i32,
    /// Size of the desktop area it shows, after rotation and scale.
    pub width: u32,
    pub height: u32,
    /// 0, 90, 180 or 270.
    pub rotation: u32,
    pub scale: f64,
    pub modes: Vec<OutMode>,
    pub make: String,
    pub model: String,
    pub serial: String,
    pub label: String,
    pub edid: Option<Edid>,
}

impl Default for Output {
    fn default() -> Self {
        Output {
            name: String::new(),
            connected: false,
            enabled: false,
            primary: false,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            rotation: 0,
            scale: 1.0,
            modes: Vec::new(),
            make: String::new(),
            model: String::new(),
            serial: String::new(),
            label: String::new(),
            edid: None,
        }
    }
}

impl Output {
    pub fn current_mode(&self) -> Option<&OutMode> {
        self.modes.iter().find(|m| m.current)
    }

    /// The mode to use when turning the output on with nothing else to go by.
    pub fn best_mode(&self) -> Option<&OutMode> {
        self.current_mode().or_else(|| self.modes.iter().find(|m| m.preferred)).or_else(|| self.modes.first())
    }

    /// Work out the desktop area from the current mode, for tools that do not say it outright.
    fn size_from_mode(&mut self) {
        let Some(m) = self.current_mode() else { return };
        let scale = if self.scale > 0.0 { self.scale } else { 1.0 };
        let (w, h) = ((m.width as f64 / scale).round() as u32, (m.height as f64 / scale).round() as u32);
        (self.width, self.height) = if self.rotation == 90 || self.rotation == 270 { (h, w) } else { (w, h) };
    }
}

/// Everything one output should be set to. The tools are always given the whole desktop at once.
#[derive(Debug, Clone, PartialEq)]
pub struct Want {
    pub name: String,
    pub on: bool,
    pub x: i32,
    pub y: i32,
    /// `OutMode::id`. `None` lets the system choose.
    pub mode: Option<String>,
    pub rotation: u32,
    pub scale: f64,
    pub primary: bool,
}

// ---------------------------------------------------------------------------
// EDID and stable ids
// ---------------------------------------------------------------------------

/// Read the few EDID fields that tell one monitor from another.
pub fn edid(bytes: &[u8]) -> Option<Edid> {
    if bytes.len() < 128 || bytes[..8] != [0, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0] {
        return None;
    }
    let packed = u16::from_be_bytes([bytes[8], bytes[9]]);
    let letter = |shift: u16| (b'A' - 1 + ((packed >> shift) & 0x1f) as u8) as char;
    let maker: String = [letter(10), letter(5), letter(0)].iter().collect();
    // The name sits in one of four 18 byte slots, marked with the tag 0xFC.
    let name = (0..4).map(|i| &bytes[54 + i * 18..72 + i * 18]).find(|d| d[..3] == [0, 0, 0] && d[3] == 0xfc).map(|d| {
        let text: Vec<u8> = d[5..].iter().copied().take_while(|&b| b != 0x0a && b != 0).collect();
        String::from_utf8_lossy(&text).trim().to_string()
    });
    Some(Edid {
        maker,
        manufacturer_id: u16::from_le_bytes([bytes[8], bytes[9]]),
        product: u16::from_le_bytes([bytes[10], bytes[11]]),
        serial: u32::from_le_bytes([bytes[12], bytes[13], bytes[14], bytes[15]]),
        name: name.filter(|n| !n.is_empty()),
    })
}

fn edid_from_hex(hex: &str) -> Option<Edid> {
    let digits: Vec<u8> = hex.bytes().filter(|b| b.is_ascii_hexdigit()).collect();
    let bytes: Vec<u8> = digits.chunks_exact(2).filter_map(|p| u8::from_str_radix(std::str::from_utf8(p).ok()?, 16).ok()).collect();
    edid(&bytes)
}

/// An id for each output that stays the same across restarts and, where the monitor has a
/// serial number, across cables. Two outputs never share one.
pub fn stable_ids(outputs: &[Output]) -> Vec<String> {
    let base = |o: &Output| -> String {
        if let Some(e) = &o.edid {
            return if e.serial != 0 { format!("{}-{:04x}-{:08x}", e.maker, e.product, e.serial) } else { format!("{}-{:04x}@{}", e.maker, e.product, o.name) };
        }
        let serial = o.serial.trim();
        if !o.model.is_empty() && !serial.is_empty() && serial != "0" {
            format!("{}-{}-{}", o.make, o.model, serial)
        } else if !o.model.is_empty() {
            format!("{}-{}@{}", o.make, o.model, o.name)
        } else {
            o.name.clone()
        }
    };
    let ids: Vec<String> = outputs.iter().map(base).collect();
    let mut seen: HashMap<&str, u32> = HashMap::new();
    for id in &ids {
        *seen.entry(id.as_str()).or_default() += 1;
    }
    // Two identical monitors that report the same serial are told apart by where they are plugged in.
    ids.iter().zip(outputs).map(|(id, o)| if seen[id.as_str()] > 1 { format!("{id}@{}", o.name) } else { id.clone() }).collect()
}

/// A short word for the kind of socket, from the connector name.
pub fn connector_kind(name: &str) -> &'static str {
    let n = name.to_ascii_uppercase();
    if n.starts_with("EDP") || n.starts_with("LVDS") || n.starts_with("DSI") {
        "Built-in"
    } else if n.starts_with("HDMI") {
        "HDMI"
    } else if n.starts_with("DP") || n.starts_with("DISPLAYPORT") {
        "DisplayPort"
    } else if n.starts_with("DVI") {
        "DVI"
    } else if n.starts_with("VGA") {
        "VGA"
    } else {
        "Other"
    }
}

// ---------------------------------------------------------------------------
// xrandr (X11)
// ---------------------------------------------------------------------------

/// "3840x2160+0+0" as (width, height, x, y).
fn geometry(s: &str) -> Option<(u32, u32, i32, i32)> {
    let (w, rest) = s.split_once('x')?;
    let cut = rest.find(['+', '-'])?;
    let (h, pos) = rest.split_at(cut);
    let second = pos[1..].find(['+', '-'])? + 1;
    let num = |t: &str| t.trim_start_matches('+').parse::<i32>().ok();
    Some((w.parse().ok()?, h.parse().ok()?, num(&pos[..second])?, num(&pos[second..])?))
}

fn xrandr_rotation(word: &str) -> Option<u32> {
    Some(match word {
        "normal" => 0,
        "left" => 90,
        "inverted" => 180,
        "right" => 270,
        _ => return None,
    })
}

fn rotation_word(degrees: u32) -> &'static str {
    match degrees {
        90 => "left",
        180 => "inverted",
        270 => "right",
        _ => "normal",
    }
}

/// Read the output of `xrandr --query --verbose`.
pub fn xrandr(text: &str) -> Vec<Output> {
    let mut outs: Vec<Output> = Vec::new();
    let mut hex = String::new();
    let mut in_edid = false;
    for line in text.lines() {
        let t = line.trim();
        if in_edid {
            if !t.is_empty() && t.bytes().all(|b| b.is_ascii_hexdigit()) {
                hex.push_str(t);
                continue;
            }
            in_edid = false;
            if let Some(o) = outs.last_mut() {
                o.edid = edid_from_hex(&hex);
            }
        }
        if !line.starts_with(char::is_whitespace) && !line.is_empty() {
            if line.starts_with("Screen ") {
                continue;
            }
            let mut words = line.split_whitespace();
            let mut o = Output { name: words.next().unwrap_or_default().to_string(), ..Default::default() };
            o.connected = words.next() == Some("connected");
            for w in words {
                if w == "primary" {
                    o.primary = true;
                } else if let Some((width, height, x, y)) = geometry(w) {
                    (o.width, o.height, o.x, o.y) = (width, height, x, y);
                    o.enabled = true;
                } else if let Some(r) = xrandr_rotation(w) {
                    o.rotation = r;
                } else if w.starts_with('(') && !w.starts_with("(0x") {
                    break; // the list of rotations the output could do, not what it is doing
                }
            }
            outs.push(o);
            continue;
        }
        let Some(o) = outs.last_mut() else { continue };
        if t == "EDID:" {
            in_edid = true;
            hex.clear();
        } else if line.starts_with("  ") && !line.starts_with('\t') && t.contains("(0x") {
            // "  3840x2160 (0x1c5) 533.250MHz +HSync -VSync *current +preferred"
            let mut words = t.split_whitespace();
            let _name = words.next();
            let id = words.next().unwrap_or_default().trim_matches(['(', ')']).to_string();
            o.modes.push(OutMode { id, current: t.contains("*current"), preferred: t.contains("+preferred"), ..Default::default() });
        } else if let Some(m) = o.modes.last_mut() {
            let after = |key: &str| t.split_whitespace().skip_while(|w| *w != key).nth(1).and_then(|n| n.parse::<u32>().ok());
            if t.starts_with("h:") {
                m.width = after("width").unwrap_or(0);
            } else if t.starts_with("v:") {
                m.height = after("height").unwrap_or(0);
                m.hz = t.split_whitespace().last().and_then(|w| w.strip_suffix("Hz")).and_then(|n| n.parse().ok()).unwrap_or(0.0);
            }
        }
    }
    if in_edid {
        if let Some(o) = outs.last_mut() {
            o.edid = edid_from_hex(&hex);
        }
    }
    for o in &mut outs {
        o.label = o.edid.as_ref().and_then(|e| e.name.clone()).unwrap_or_default();
    }
    outs
}

/// The arguments for one `xrandr` call that sets every output at once.
pub fn xrandr_args(wants: &[Want]) -> Vec<String> {
    let mut a = Vec::new();
    for w in wants {
        a.extend(["--output".to_string(), w.name.clone()]);
        if !w.on {
            a.push("--off".into());
            continue;
        }
        match &w.mode {
            Some(id) => a.extend(["--mode".to_string(), id.clone()]),
            None => a.push("--auto".into()),
        }
        a.extend(["--pos".to_string(), format!("{}x{}", w.x, w.y), "--rotate".to_string(), rotation_word(w.rotation).to_string()]);
        if w.primary {
            a.push("--primary".into());
        }
    }
    a
}

// ---------------------------------------------------------------------------
// wlr-randr (Sway, Hyprland and other wlroots desktops)
// ---------------------------------------------------------------------------

/// Read the plain output of `wlr-randr`.
pub fn wlr_randr(text: &str) -> Vec<Output> {
    let mut outs: Vec<Output> = Vec::new();
    let mut in_modes = false;
    for line in text.lines() {
        if line.trim().is_empty() {
            continue;
        }
        if !line.starts_with(' ') {
            let (name, rest) = line.split_once(' ').unwrap_or((line, ""));
            outs.push(Output { name: name.to_string(), connected: true, label: rest.trim().trim_matches('"').to_string(), ..Default::default() });
            in_modes = false;
            continue;
        }
        let Some(o) = outs.last_mut() else { continue };
        let t = line.trim();
        if in_modes && line.starts_with("    ") {
            // "3840x2160 px, 59.997002 Hz (preferred, current)"
            let Some((size, rest)) = t.split_once(" px") else { continue };
            let Some((w, h)) = size.split_once('x') else { continue };
            let hz = rest.trim_start_matches(',').trim().split(" Hz").next().unwrap_or("").trim();
            let flags = rest.split_once('(').map(|f| f.1).unwrap_or("");
            // The refresh rate is handed back exactly as printed, so the tool finds the same mode again.
            o.modes.push(OutMode {
                id: if hz.is_empty() { size.to_string() } else { format!("{size}@{hz}Hz") },
                width: w.parse().unwrap_or(0),
                height: h.parse().unwrap_or(0),
                hz: hz.parse().unwrap_or(0.0),
                current: flags.contains("current"),
                preferred: flags.contains("preferred"),
                ..Default::default()
            });
            continue;
        }
        in_modes = t == "Modes:";
        let Some((key, value)) = t.split_once(':') else { continue };
        let value = value.trim();
        let known = |v: &str| if v == "(null)" || v.eq_ignore_ascii_case("unknown") { String::new() } else { v.to_string() };
        match key {
            "Enabled" => o.enabled = value == "yes",
            "Make" => o.make = known(value),
            "Model" => o.model = known(value),
            "Serial" => o.serial = known(value),
            "Position" => {
                if let Some((x, y)) = value.split_once(',') {
                    (o.x, o.y) = (x.trim().parse().unwrap_or(0), y.trim().parse().unwrap_or(0));
                }
            }
            "Transform" => o.rotation = value.trim_start_matches("flipped").trim_start_matches('-').parse().unwrap_or(0),
            "Scale" => o.scale = value.parse().unwrap_or(1.0),
            _ => {}
        }
    }
    for o in &mut outs {
        if !o.model.is_empty() {
            o.label = o.model.clone();
        }
        if o.enabled {
            o.size_from_mode();
        }
    }
    outs
}

/// The arguments for one `wlr-randr` call that sets every output at once.
pub fn wlr_args(wants: &[Want]) -> Vec<String> {
    let mut a = Vec::new();
    for w in wants {
        a.extend(["--output".to_string(), w.name.clone()]);
        if !w.on {
            a.push("--off".into());
            continue;
        }
        a.push("--on".into());
        match &w.mode {
            Some(id) => a.extend(["--mode".to_string(), id.clone()]),
            None => a.push("--preferred".into()),
        }
        let turn = if w.rotation == 0 { "normal".to_string() } else { w.rotation.to_string() };
        a.extend(["--pos".to_string(), format!("{},{}", w.x, w.y), "--transform".to_string(), turn, "--scale".to_string(), format!("{}", w.scale)]);
    }
    a
}

// ---------------------------------------------------------------------------
// kscreen-doctor (KDE Plasma)
// ---------------------------------------------------------------------------

/// Read the output of `kscreen-doctor --json`.
pub fn kscreen(text: &str) -> Result<Vec<Output>, String> {
    let root: serde_json::Value = serde_json::from_str(text).map_err(|_| "KDE's display tool gave an answer Glance could not read".to_string())?;
    let int = |v: &serde_json::Value| v.as_f64().unwrap_or(0.0).round() as i64;
    let mut outs = Vec::new();
    for v in root["outputs"].as_array().map(Vec::as_slice).unwrap_or(&[]) {
        let name = v["name"].as_str().unwrap_or_default().to_string();
        if name.is_empty() {
            continue;
        }
        let current = v["currentModeId"].as_str().unwrap_or_default();
        let preferred: Vec<&str> = v["preferredModes"].as_array().map(|a| a.iter().filter_map(|p| p.as_str()).collect()).unwrap_or_default();
        let modes = v["modes"]
            .as_array()
            .map(Vec::as_slice)
            .unwrap_or(&[])
            .iter()
            .filter_map(|m| {
                let id = m["id"].as_str()?.to_string();
                Some(OutMode {
                    width: int(&m["size"]["width"]) as u32,
                    height: int(&m["size"]["height"]) as u32,
                    hz: m["refreshRate"].as_f64().unwrap_or(0.0),
                    current: id == current,
                    preferred: preferred.contains(&id.as_str()),
                    id,
                    ..Default::default()
                })
            })
            .collect();
        let mut o = Output {
            name,
            connected: v["connected"].as_bool().unwrap_or(true),
            enabled: v["enabled"].as_bool().unwrap_or(true),
            // Newer Plasma numbers the outputs in order of importance; older ones had a yes or no.
            primary: v["priority"].as_i64() == Some(1) || v["primary"].as_bool() == Some(true),
            x: int(&v["pos"]["x"]) as i32,
            y: int(&v["pos"]["y"]) as i32,
            // KDE counts a quarter turn as 2, upside down as 4 and three quarters as 8.
            rotation: match v["rotation"].as_i64() {
                Some(2) => 90,
                Some(4) => 180,
                Some(8) => 270,
                _ => 0,
            },
            scale: v["scale"].as_f64().filter(|s| *s > 0.0).unwrap_or(1.0),
            modes,
            ..Default::default()
        };
        o.size_from_mode();
        if o.width == 0 {
            (o.width, o.height) = (int(&v["size"]["width"]) as u32, int(&v["size"]["height"]) as u32);
        }
        outs.push(o);
    }
    Ok(outs)
}

/// The arguments for one `kscreen-doctor` call that sets every output at once.
pub fn kscreen_args(wants: &[Want]) -> Vec<String> {
    let mut a = Vec::new();
    for w in wants {
        let out = format!("output.{}", w.name);
        if !w.on {
            a.push(format!("{out}.disable"));
            continue;
        }
        a.push(format!("{out}.enable"));
        if let Some(id) = &w.mode {
            a.push(format!("{out}.mode.{id}"));
        }
        let turn = if w.rotation == 0 { "none" } else { rotation_word(w.rotation) };
        a.extend([format!("{out}.position.{},{}", w.x, w.y), format!("{out}.rotation.{turn}"), format!("{out}.scale.{}", w.scale)]);
        if w.primary {
            a.push(format!("{out}.primary"));
        }
    }
    a
}

// ---------------------------------------------------------------------------
// GNOME (Mutter's DisplayConfig service, reached with gdbus)
// ---------------------------------------------------------------------------

/// A value as `gdbus` prints it.
#[derive(Debug, Clone, PartialEq)]
pub enum Gv {
    Str(String),
    Num(f64),
    Bool(bool),
    /// A tuple or an array; Glance has no need to tell them apart.
    List(Vec<Gv>),
    Dict(Vec<(Gv, Gv)>),
}

impl Gv {
    fn list(&self) -> &[Gv] {
        match self {
            Gv::List(l) => l,
            _ => &[],
        }
    }
    fn at(&self, i: usize) -> &Gv {
        static NOTHING: Gv = Gv::List(Vec::new());
        self.list().get(i).unwrap_or(&NOTHING)
    }
    fn text(&self) -> &str {
        match self {
            Gv::Str(s) => s,
            _ => "",
        }
    }
    fn num(&self) -> f64 {
        match self {
            Gv::Num(n) => *n,
            _ => 0.0,
        }
    }
    fn key(&self, name: &str) -> Option<&Gv> {
        match self {
            Gv::Dict(d) => d.iter().find(|(k, _)| k.text() == name).map(|(_, v)| v),
            _ => None,
        }
    }
}

struct GvReader {
    s: Vec<char>,
    i: usize,
}

impl GvReader {
    fn space(&mut self) {
        while self.s.get(self.i).is_some_and(|c| c.is_whitespace()) {
            self.i += 1;
        }
    }

    /// Step over `c` if it is next.
    fn eat(&mut self, c: char) -> bool {
        self.space();
        let hit = self.s.get(self.i) == Some(&c);
        if hit {
            self.i += 1;
        }
        hit
    }

    fn value(&mut self) -> Option<Gv> {
        self.space();
        let c = *self.s.get(self.i)?;
        match c {
            '(' | '[' => {
                let close = if c == '(' { ')' } else { ']' };
                self.i += 1;
                let mut items = Vec::new();
                while !self.eat(close) {
                    items.push(self.value()?);
                    self.eat(',');
                }
                Some(Gv::List(items))
            }
            '{' => {
                self.i += 1;
                let mut items = Vec::new();
                while !self.eat('}') {
                    let k = self.value()?;
                    if !self.eat(':') {
                        return None;
                    }
                    items.push((k, self.value()?));
                    self.eat(',');
                }
                Some(Gv::Dict(items))
            }
            '<' => {
                self.i += 1;
                let v = self.value()?;
                self.eat('>').then_some(v)
            }
            '\'' | '"' => {
                self.i += 1;
                let mut out = String::new();
                loop {
                    let ch = *self.s.get(self.i)?;
                    self.i += 1;
                    if ch == c {
                        break;
                    }
                    if ch != '\\' {
                        out.push(ch);
                        continue;
                    }
                    let e = *self.s.get(self.i)?;
                    self.i += 1;
                    match e {
                        'n' => out.push('\n'),
                        't' => out.push('\t'),
                        'u' | 'U' => {
                            let len = if e == 'u' { 4 } else { 8 };
                            let code: String = self.s.get(self.i..self.i + len)?.iter().collect();
                            self.i += len;
                            out.push(u32::from_str_radix(&code, 16).ok().and_then(char::from_u32).unwrap_or('?'));
                        }
                        other => out.push(other),
                    }
                }
                Some(Gv::Str(out))
            }
            _ => {
                let start = self.i;
                while self.s.get(self.i).is_some_and(|c| !c.is_whitespace() && !",)]}>:".contains(*c)) {
                    self.i += 1;
                }
                let word: String = self.s[start..self.i].iter().collect();
                match word.as_str() {
                    "" => None,
                    "true" => Some(Gv::Bool(true)),
                    "false" => Some(Gv::Bool(false)),
                    // A note about the type of what follows ("uint32 5", "@a{sv} {}"), not a value.
                    // Type notes may themselves hold braces, so step past the whole of one.
                    w if w.starts_with('@') => {
                        while self.s.get(self.i).is_some_and(|c| !c.is_whitespace()) {
                            self.i += 1;
                        }
                        self.value()
                    }
                    "byte" | "int16" | "uint16" | "int32" | "uint32" | "int64" | "uint64" | "handle" | "double" | "boolean" | "objectpath" | "signature" => self.value(),
                    w => w.parse().ok().map(Gv::Num),
                }
            }
        }
    }
}

/// Read one value in the text form `gdbus call` prints.
pub fn gvariant(text: &str) -> Option<Gv> {
    GvReader { s: text.chars().collect(), i: 0 }.value()
}

/// Read the reply to Mutter's GetCurrentState: the serial number that must be handed back with
/// any change, and the outputs.
pub fn mutter_state(text: &str) -> Result<(u32, Vec<Output>), String> {
    let root = gvariant(text).filter(|r| r.list().len() >= 3).ok_or("GNOME gave an answer about the displays that Glance could not read")?;
    // In "logical" layout a display's place on the desktop is counted in scaled units.
    let scaled_layout = root.at(3).key("layout-mode").map(|v| v.num() as u32) != Some(2);
    let mut outs = Vec::new();
    for m in root.at(1).list() {
        let spec = m.at(0);
        let props = m.at(2);
        let mut o = Output {
            name: spec.at(0).text().to_string(),
            connected: true,
            make: spec.at(1).text().to_string(),
            model: spec.at(2).text().to_string(),
            serial: spec.at(3).text().to_string(),
            label: props.key("display-name").map(|v| v.text().to_string()).unwrap_or_default(),
            ..Default::default()
        };
        for mode in m.at(1).list() {
            let flag = |name: &str| mode.at(6).key(name) == Some(&Gv::Bool(true));
            o.modes.push(OutMode {
                id: mode.at(0).text().to_string(),
                width: mode.at(1).num() as u32,
                height: mode.at(2).num() as u32,
                hz: mode.at(3).num(),
                preferred_scale: Some(mode.at(4).num()).filter(|s| *s > 0.0),
                scales: mode.at(5).list().iter().map(Gv::num).collect(),
                current: flag("is-current"),
                preferred: flag("is-preferred"),
            });
        }
        for l in root.at(2).list() {
            if !l.at(5).list().iter().any(|s| s.at(0).text() == o.name) {
                continue;
            }
            o.enabled = true;
            (o.x, o.y) = (l.at(0).num() as i32, l.at(1).num() as i32);
            let scale = l.at(2).num();
            o.scale = if scale > 0.0 { scale } else { 1.0 };
            o.rotation = (l.at(3).num() as u32 % 4) * 90;
            o.primary = l.at(4) == &Gv::Bool(true);
            let real = o.scale;
            if !scaled_layout {
                o.scale = 1.0;
            }
            o.size_from_mode();
            o.scale = real;
        }
        outs.push(o);
    }
    Ok((root.at(0).num() as u32, outs))
}

fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;").replace('\'', "&apos;")
}

fn monitor_spec(o: &Output, indent: &str) -> String {
    let i = indent;
    format!(
        "{i}<monitorspec>\n{i}  <connector>{}</connector>\n{i}  <vendor>{}</vendor>\n{i}  <product>{}</product>\n{i}  <serial>{}</serial>\n{i}</monitorspec>\n",
        xml_escape(&o.name),
        xml_escape(&o.make),
        xml_escape(&o.model),
        xml_escape(&o.serial)
    )
}

/// One `<configuration>` for GNOME's ~/.config/monitors.xml, describing the outputs as they are.
/// GNOME reads that file when a session starts and picks the configuration made for the
/// monitors it finds. Positions are in whatever units the session uses, which is also what GNOME
/// assumes when a configuration does not say.
pub fn mutter_xml_config(outs: &[Output]) -> String {
    let mut x = String::from("  <configuration>\n");
    // Outputs at the same place show the same picture, and GNOME keeps them as one logical monitor.
    let mut groups: Vec<Vec<&Output>> = Vec::new();
    for o in outs.iter().filter(|o| o.enabled && o.current_mode().is_some()) {
        match groups.iter_mut().find(|g| (g[0].x, g[0].y) == (o.x, o.y)) {
            Some(g) => g.push(o),
            None => groups.push(vec![o]),
        }
    }
    for g in &groups {
        let lead = g[0];
        x += "    <logicalmonitor>\n";
        x += &format!("      <x>{}</x>\n      <y>{}</y>\n      <scale>{}</scale>\n", lead.x, lead.y, if lead.scale > 0.0 { lead.scale } else { 1.0 });
        if g.iter().any(|o| o.primary) {
            x += "      <primary>yes</primary>\n";
        }
        let turn = match lead.rotation {
            90 => Some("left"),
            180 => Some("upside_down"),
            270 => Some("right"),
            _ => None,
        };
        if let Some(turn) = turn {
            x += &format!("      <transform>\n        <rotation>{turn}</rotation>\n        <flipped>no</flipped>\n      </transform>\n");
        }
        for o in g {
            let m = o.current_mode().expect("filtered above");
            x += "      <monitor>\n";
            x += &monitor_spec(o, "        ");
            x += &format!("        <mode>\n          <width>{}</width>\n          <height>{}</height>\n          <rate>{}</rate>\n        </mode>\n", m.width, m.height, m.hz);
            x += "      </monitor>\n";
        }
        x += "    </logicalmonitor>\n";
    }
    let off: Vec<&Output> = outs.iter().filter(|o| !(o.enabled && o.current_mode().is_some())).collect();
    if !off.is_empty() {
        x += "    <disabled>\n";
        for o in off {
            x += &monitor_spec(o, "      ");
        }
        x += "    </disabled>\n";
    }
    x += "  </configuration>\n";
    x
}

/// The monitors a `<configuration>` is for, as GNOME tells configurations apart: every
/// connector, maker, model and serial in it, on or off, in a fixed order.
fn monitors_xml_key(block: &str) -> Vec<String> {
    let field = |spec: &str, tag: &str| -> String {
        let open = format!("<{tag}>");
        let close = format!("</{tag}>");
        spec.find(&open).and_then(|a| spec[a + open.len()..].find(&close).map(|b| spec[a + open.len()..a + open.len() + b].trim().to_string())).unwrap_or_default()
    };
    let mut key: Vec<String> = block
        .split("<monitorspec>")
        .skip(1)
        .map(|rest| {
            let spec = rest.split("</monitorspec>").next().unwrap_or_default();
            ["connector", "vendor", "product", "serial"].iter().map(|t| field(spec, t)).collect::<Vec<_>>().join("\u{1}")
        })
        .collect();
    key.sort();
    key
}

/// GNOME's monitors.xml with `config` in place of the configuration for the same monitors, or
/// added if there is none. Everything else in the file is kept as it was.
pub fn monitors_xml_merge(existing: Option<&str>, config: &str) -> String {
    let key = monitors_xml_key(config);
    let Some(text) = existing.filter(|t| t.contains("<monitors") && t.contains("</monitors>")) else {
        return format!("<monitors version=\"2\">\n{config}</monitors>\n");
    };
    let (mut out, mut rest, mut replaced) = (String::new(), text, false);
    while let Some(start) = rest.find("<configuration>") {
        let Some(len) = rest[start..].find("</configuration>") else { break };
        let end = start + len + "</configuration>".len();
        let block = &rest[start..end];
        out.push_str(&rest[..start]);
        if !replaced && monitors_xml_key(block) == key {
            out.push_str(config.trim());
            replaced = true;
        } else {
            out.push_str(block);
        }
        rest = &rest[end..];
    }
    out.push_str(rest);
    if !replaced {
        let at = out.rfind("</monitors>").unwrap_or(out.len());
        out.insert_str(at, config);
    }
    out
}

fn gv_quote(s: &str) -> String {
    format!("'{}'", s.replace('\\', "\\\\").replace('\'', "\\'"))
}

/// The list of displays for Mutter's ApplyMonitorsConfig, in the text form `gdbus call` reads.
/// Displays that are off are simply left out.
pub fn mutter_config(wants: &[Want]) -> String {
    let items: Vec<String> = wants
        .iter()
        .filter(|w| w.on)
        .map(|w| format!("({}, {}, {:?}, {}, {}, [({}, {}, {{}})])", w.x, w.y, w.scale, w.rotation / 90, w.primary, gv_quote(&w.name), gv_quote(w.mode.as_deref().unwrap_or_default())))
        .collect();
    format!("[{}]", items.join(", "))
}

// ---------------------------------------------------------------------------
// ddcutil (monitor inputs and power)
// ---------------------------------------------------------------------------

/// One monitor `ddcutil detect` could talk to.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct DdcDisplay {
    /// The number in /dev/i2c-N. Naming it saves ddcutil searching again on every call.
    pub bus: u32,
    /// For example "card0-DP-1".
    pub connector: String,
    pub maker: String,
    pub model: String,
    pub product: u16,
    pub serial: u32,
}

/// Read the output of `ddcutil detect`. Monitors it lists as invalid are left out.
pub fn ddcutil_detect(text: &str) -> Vec<DdcDisplay> {
    let mut out: Vec<DdcDisplay> = Vec::new();
    let mut usable = false;
    for line in text.lines() {
        if !line.starts_with(char::is_whitespace) && !line.trim().is_empty() {
            usable = line.starts_with("Display ");
            if usable {
                out.push(DdcDisplay::default());
            }
            continue;
        }
        let Some(d) = out.last_mut().filter(|_| usable) else { continue };
        let Some((key, value)) = line.trim().split_once(':') else { continue };
        let value = value.trim();
        match key.trim() {
            "I2C bus" => d.bus = value.rsplit('-').next().and_then(|n| n.parse().ok()).unwrap_or(0),
            "DRM connector" | "DRM_connector" => d.connector = value.to_string(),
            "Mfg id" => d.maker = value.split_whitespace().next().unwrap_or_default().to_string(),
            "Model" => d.model = value.to_string(),
            "Product code" => d.product = value.split_whitespace().next().and_then(|n| n.parse().ok()).unwrap_or(0),
            "Binary serial number" => d.serial = value.split_whitespace().next().and_then(|n| n.parse().ok()).unwrap_or(0),
            _ => {}
        }
    }
    out
}

/// Which output a monitor found by ddcutil is plugged into.
pub fn ddc_match(d: &DdcDisplay, outs: &[Output]) -> Option<usize> {
    // The connector name is the surest sign, but X11 sometimes names sockets differently from
    // the kernel ("HDMI-1" against "HDMI-A-1"), so what the monitor says about itself is the fallback.
    let plain = |n: &str| n.to_ascii_uppercase().replace("-A-", "-").replace("DISPLAYPORT", "DP");
    let socket = d.connector.split_once('-').filter(|(card, _)| card.starts_with("card")).map(|(_, rest)| rest).unwrap_or(&d.connector);
    if !socket.is_empty() {
        if let Some(i) = outs.iter().position(|o| o.name == socket) {
            return Some(i);
        }
    }
    // Older versions of ddcutil print only the maker and model name, newer ones the numbers too.
    let same = |o: &&Output| {
        o.edid.as_ref().is_some_and(|e| e.maker == d.maker && if d.product != 0 { e.product == d.product && e.serial == d.serial } else { !d.model.is_empty() && e.name.as_deref() == Some(d.model.as_str()) })
    };
    let mut alike = outs.iter().enumerate().filter(|(_, o)| same(o));
    match (alike.next(), alike.next()) {
        (Some((i, _)), None) => Some(i),
        // Two monitors that look the same: only the socket can settle it.
        _ => outs.iter().position(|o| !socket.is_empty() && plain(&o.name) == plain(socket)),
    }
}

/// From a monitor's own capabilities wording, for example
/// "(prot(monitor)model(U2515H)vcp(10 60(0F 10 11 12) D6(01 04 05)))": the model name and the
/// input sources it offers.
pub fn raw_caps(raw: &str) -> (Option<String>, Vec<u8>) {
    let mut model = None;
    let mut inputs = Vec::new();
    if let Some(i) = raw.find("model(") {
        let rest = &raw[i + 6..];
        model = Some(rest[..rest.find(')').unwrap_or(rest.len())].trim().to_string()).filter(|m| !m.is_empty());
    }
    if let Some(i) = raw.find("vcp(") {
        let body = &raw[i + 4..];
        let at = if body.starts_with("60(") { Some(0) } else { body.find(" 60(").map(|p| p + 1) };
        if let Some(at) = at {
            let list = &body[at + 3..];
            inputs = list[..list.find(')').unwrap_or(list.len())].split_whitespace().filter_map(|h| u8::from_str_radix(h, 16).ok()).collect();
        }
    }
    (model, inputs)
}

/// From `ddcutil capabilities`: the model name and the input sources the monitor offers.
pub fn ddcutil_caps(text: &str) -> (Option<String>, Vec<u8>) {
    let hex = |h: &str| u8::from_str_radix(h.trim().trim_start_matches("0x").trim_start_matches('x'), 16).ok();
    let mut model = None;
    let mut inputs = Vec::new();
    let mut in_input = false;
    for line in text.lines() {
        let t = line.trim();
        if let Some(raw) = t.split_once("capabilities string:").map(|p| p.1) {
            // The monitor's own wording, which ddcutil prints when asked to be brief.
            let (m, i) = raw_caps(raw);
            model = m.or(model);
            if !i.is_empty() {
                inputs = i;
            }
        } else if let Some(m) = t.strip_prefix("Model:") {
            model = Some(m.trim().to_string()).filter(|m| !m.is_empty());
        } else if let Some(f) = t.strip_prefix("Feature:") {
            in_input = f.trim().to_ascii_lowercase().starts_with("60");
        } else if in_input {
            if let Some(rest) = t.strip_prefix("Values:") {
                // Either the codes follow on this line, or one per line below.
                inputs.extend(rest.split_whitespace().take_while(|w| !w.starts_with('(')).filter_map(hex));
            } else if let Some((code, _)) = t.split_once(':') {
                inputs.extend(hex(code));
            }
        }
    }
    (model, inputs)
}

/// From `ddcutil --brief getvcp <code>`: the current value, for example "VCP 60 SNC x0f" gives 0x0f.
pub fn ddcutil_value(text: &str) -> Option<u8> {
    let line = text.lines().find(|l| l.trim_start().starts_with("VCP "))?;
    let words: Vec<&str> = line.split_whitespace().collect();
    match *words.get(2)? {
        "SNC" | "CNC" | "CND" => u8::from_str_radix(words.last()?.trim_start_matches('x'), 16).ok(),
        "C" => words.get(3)?.parse::<u32>().ok().map(|n| (n & 0xff) as u8),
        _ => None,
    }
}

// ---------------------------------------------------------------------------
// pactl (sound)
// ---------------------------------------------------------------------------

/// From `pactl list sinks`: (name, description) of each sound output.
pub fn pactl_sinks(text: &str) -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = Vec::new();
    for line in text.lines() {
        if line.starts_with("Sink #") {
            out.push((String::new(), String::new()));
            continue;
        }
        // Only the sink's own lines, one tab in. Deeper lines belong to its ports and properties.
        let Some(own) = line.strip_prefix('\t').filter(|l| !l.starts_with(char::is_whitespace)) else { continue };
        let Some(sink) = out.last_mut() else { continue };
        if let Some(v) = own.strip_prefix("Name:") {
            sink.0 = v.trim().to_string();
        } else if let Some(v) = own.strip_prefix("Description:") {
            sink.1 = v.trim().to_string();
        }
    }
    out.retain(|s| !s.0.is_empty());
    out
}

/// From `pactl info`: the name of the default sound output.
pub fn pactl_default(text: &str) -> Option<String> {
    text.lines().find_map(|l| l.trim().strip_prefix("Default Sink:")).map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

/// From `pactl list short sink-inputs`: the number of each thing that is playing.
pub fn pactl_playing(text: &str) -> Vec<String> {
    text.lines().filter_map(|l| l.split_whitespace().next()).filter(|n| n.bytes().all(|b| b.is_ascii_digit())).map(str::to_string).collect()
}

// ---------------------------------------------------------------------------
// DDC/CI messages, for systems where Glance speaks to the monitor itself (macOS)
// ---------------------------------------------------------------------------

/// Wrap a message for sending to a monitor: its length, the message, then a check byte.
pub fn ddc_packet(message: &[u8]) -> Vec<u8> {
    let mut packet = Vec::with_capacity(message.len() + 2);
    packet.push(0x80 | message.len() as u8);
    packet.extend_from_slice(message);
    // The check covers the two addresses as well: the monitor's (0x6E) and the sender's (0x51).
    packet.push(packet.iter().fold(0x6E ^ 0x51, |sum, b| sum ^ b));
    packet
}

/// Unwrap what a monitor sent back. Gives the message inside, or nothing if the bytes are not a
/// whole answer with a correct check byte, or the monitor had nothing to say.
pub fn ddc_reply(bytes: &[u8]) -> Option<Vec<u8>> {
    let length = (*bytes.get(1)? & 0x7F) as usize;
    if bytes[0] != 0x6E || bytes[1] & 0x80 == 0 || length == 0 || bytes.len() < length + 3 {
        return None;
    }
    let check = bytes[..length + 2].iter().fold(0x50, |sum, b| sum ^ b);
    (check == bytes[length + 2]).then(|| bytes[2..length + 2].to_vec())
}

/// From the answer to "what is setting `code`": its value now and the most it can be.
pub fn ddc_value(answer: &[u8], code: u8) -> Option<(u16, u16)> {
    // 0x02 marks an answer about a setting. The next byte is 0 when the monitor has that setting.
    if answer.len() < 8 || answer[0] != 0x02 || answer[1] != 0 || answer[2] != code {
        return None;
    }
    Some((u16::from_be_bytes([answer[6], answer[7]]), u16::from_be_bytes([answer[4], answer[5]])))
}

/// From one answer to "send your capabilities from letter `at` on": the letters. Empty at the end.
pub fn ddc_caps_piece(answer: &[u8], at: u16) -> Option<&[u8]> {
    if answer.len() < 3 || answer[0] != 0xE3 || u16::from_be_bytes([answer[1], answer[2]]) != at {
        return None;
    }
    Some(&answer[3..])
}

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------

/// Wrap pixels as the bytes of a BMP file. `rgbx` is four bytes a pixel (red, green, blue, unused), top row first.
pub fn bmp(rgbx: &[u8], width: u32, height: u32) -> Vec<u8> {
    let stride = ((width * 3 + 3) / 4 * 4) as usize;
    let size = stride * height as usize;
    let mut file = Vec::with_capacity(54 + size);
    file.extend_from_slice(b"BM");
    file.extend_from_slice(&((54 + size) as u32).to_le_bytes());
    file.extend_from_slice(&[0; 4]);
    file.extend_from_slice(&54u32.to_le_bytes());
    file.extend_from_slice(&40u32.to_le_bytes());
    file.extend_from_slice(&(width as i32).to_le_bytes());
    file.extend_from_slice(&(height as i32).to_le_bytes());
    file.extend_from_slice(&1u16.to_le_bytes());
    file.extend_from_slice(&24u16.to_le_bytes());
    file.extend_from_slice(&[0; 24]);
    // BMP files keep the bottom row first and the colours in blue, green, red order.
    for row in (0..height as usize).rev() {
        let line = &rgbx[row * width as usize * 4..(row + 1) * width as usize * 4];
        for p in line.chunks_exact(4) {
            file.extend_from_slice(&[p[2], p[1], p[0]]);
        }
        file.resize(file.len() + stride - width as usize * 3, 0);
    }
    file
}

#[cfg(test)]
mod monitors_xml_tests {
    use super::*;

    fn out(name: &str, x: i32, on: bool, primary: bool) -> Output {
        let mode = OutMode { id: "1920x1080@60".into(), width: 1920, height: 1080, hz: 60.0, current: on, ..Default::default() };
        Output { name: name.into(), connected: true, enabled: on, primary, x, scale: 1.0, make: "DEL".into(), model: "DELL U2720Q".into(), serial: format!("S-{name}"), modes: vec![mode], ..Default::default() }
    }

    #[test]
    fn a_configuration_describes_the_layout() {
        let mut turned = out("HDMI-1", 1920, true, false);
        turned.rotation = 90;
        let x = mutter_xml_config(&[out("DP-1", 0, true, true), turned, out("DP-2", 0, false, false)]);
        assert!(x.starts_with("  <configuration>\n    <logicalmonitor>\n      <x>0</x>\n      <y>0</y>\n      <scale>1</scale>\n      <primary>yes</primary>\n"));
        assert!(x.contains("<rotation>left</rotation>"));
        assert!(x.contains("<connector>DP-1</connector>") && x.contains("<rate>60</rate>"));
        assert_eq!(x.matches("<logicalmonitor>").count(), 2);
        assert!(x.contains("    <disabled>\n      <monitorspec>\n        <connector>DP-2</connector>"));
    }

    #[test]
    fn merging_replaces_only_the_same_monitors() {
        let both = [out("DP-1", 0, true, true), out("HDMI-1", 1920, true, false)];
        let other = mutter_xml_config(&[out("eDP-1", 0, true, true)]);
        let old_both = mutter_xml_config(&[out("DP-1", 0, false, false), out("HDMI-1", 0, true, true)]);
        let file = format!("<monitors version=\"2\">\n{other}{old_both}</monitors>\n");
        let new_both = mutter_xml_config(&both);
        let merged = monitors_xml_merge(Some(&file), &new_both);
        assert_eq!(merged.matches("<configuration>").count(), 2);
        assert!(merged.contains(other.trim()));
        assert!(merged.contains(new_both.trim()));
        assert!(!merged.contains(old_both.trim()));
        // A new set of monitors is added; no file at all gets a new one.
        let added = monitors_xml_merge(Some(&file), &mutter_xml_config(&[out("DP-3", 0, true, true)]));
        assert_eq!(added.matches("<configuration>").count(), 3);
        assert!(added.trim_end().ends_with("</monitors>"));
        assert_eq!(monitors_xml_merge(None, &other), format!("<monitors version=\"2\">\n{other}</monitors>\n"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A real-shaped EDID header for a Dell monitor: maker DEL, product 0x4147, serial 0x30544d4c.
    fn dell_edid() -> Vec<u8> {
        let mut e = vec![0u8; 128];
        e[..8].copy_from_slice(&[0, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0]);
        e[8..16].copy_from_slice(&[0x10, 0xac, 0x47, 0x41, 0x4c, 0x4d, 0x54, 0x30]);
        e[90..95].copy_from_slice(&[0, 0, 0, 0xfc, 0]);
        e[95..108].copy_from_slice(b"DELL U2720Q\n ");
        e
    }

    fn hex_lines(bytes: &[u8]) -> String {
        bytes.chunks(16).map(|c| format!("\t\t{}\n", c.iter().map(|b| format!("{b:02x}")).collect::<String>())).collect()
    }

    fn xrandr_sample() -> String {
        format!(
            "Screen 0: minimum 320 x 200, current 6000 x 2160, maximum 16384 x 16384
DP-1 connected primary 3840x2160+0+0 (0x1c5) normal (normal left inverted right x axis y axis) 597mm x 336mm
\tIdentifier: 0x42
\tTimestamp:  2203374
\tSubpixel:   unknown
\tGamma:      1.0:1.0:1.0
\tBrightness: 1.0
\tClones:
\tCRTC:       0
\tCRTCs:      0 1 2
\tTransform:  1.000000 0.000000 0.000000
\t            0.000000 1.000000 0.000000
\t            0.000000 0.000000 1.000000
\t           filter:
\tEDID:
{}\tnon-desktop: 0
\t\trange: (0, 1)
  3840x2160 (0x1c5) 533.250MHz +HSync -VSync *current +preferred
        h: width  3840 start 3888 end 3920 total 4000 skew    0 clock 133.31KHz
        v: height 2160 start 2163 end 2168 total 2222           clock  60.00Hz
  1920x1080 (0x1c6) 148.500MHz +HSync +VSync
        h: width  1920 start 2008 end 2052 total 2200 skew    0 clock  67.50KHz
        v: height 1080 start 1084 end 1089 total 1125           clock  60.00Hz
  1920x1080 (0x1c7) 74.250MHz +HSync +VSync
        h: width  1920 start 2008 end 2052 total 2200 skew    0 clock  33.75KHz
        v: height 1080 start 1084 end 1089 total 1125           clock  30.00Hz
HDMI-1 connected 1080x1920+3840+0 (0x1d0) left (normal left inverted right x axis y axis) 527mm x 296mm
\tIdentifier: 0x43
\tCRTC:       1
  1920x1080 (0x1d0) 148.500MHz +HSync +VSync *current +preferred
        h: width  1920 start 2008 end 2052 total 2200 skew    0 clock  67.50KHz
        v: height 1080 start 1084 end 1089 total 1125           clock  60.00Hz
DP-2 connected (normal left inverted right x axis y axis)
\tIdentifier: 0x44
  2560x1440 (0x1e0) 241.500MHz +HSync -VSync +preferred
        h: width  2560 start 2608 end 2640 total 2720 skew    0 clock  88.79KHz
        v: height 1440 start 1443 end 1448 total 1481           clock  59.95Hz
HDMI-2 disconnected (normal left inverted right x axis y axis)
\tIdentifier: 0x45
",
            hex_lines(&dell_edid())
        )
    }

    #[test]
    fn reads_edid() {
        let e = edid(&dell_edid()).unwrap();
        assert_eq!(e.maker, "DEL");
        assert_eq!(e.product, 0x4147);
        assert_eq!(e.serial, 0x30544d4c);
        assert_eq!(e.manufacturer_id, 0xac10);
        assert_eq!(e.name.as_deref(), Some("DELL U2720Q"));
        assert!(edid(&[0u8; 128]).is_none());
        assert!(edid(&[0u8; 10]).is_none());
    }

    #[test]
    fn reads_xrandr() {
        let outs = xrandr(&xrandr_sample());
        assert_eq!(outs.len(), 4);
        let a = &outs[0];
        assert_eq!((a.name.as_str(), a.connected, a.enabled, a.primary), ("DP-1", true, true, true));
        assert_eq!((a.x, a.y, a.width, a.height, a.rotation), (0, 0, 3840, 2160, 0));
        assert_eq!(a.modes.len(), 3);
        assert_eq!(a.modes[0], OutMode { id: "0x1c5".into(), width: 3840, height: 2160, hz: 60.0, current: true, preferred: true, ..Default::default() });
        assert_eq!((a.modes[2].id.as_str(), a.modes[2].hz), ("0x1c7", 30.0));
        assert_eq!(a.label, "DELL U2720Q");
        assert_eq!(a.edid.as_ref().unwrap().maker, "DEL");

        let b = &outs[1];
        assert_eq!((b.enabled, b.primary, b.x, b.y, b.width, b.height, b.rotation), (true, false, 3840, 0, 1080, 1920, 90));
        assert!(b.edid.is_none());

        let c = &outs[2];
        assert_eq!((c.connected, c.enabled, c.modes.len()), (true, false, 1));
        assert!(c.current_mode().is_none());
        assert_eq!(c.best_mode().unwrap().id, "0x1e0");

        assert_eq!((outs[3].name.as_str(), outs[3].connected, outs[3].enabled), ("HDMI-2", false, false));
    }

    #[test]
    fn reads_odd_geometry() {
        assert_eq!(geometry("3840x2160+0+0"), Some((3840, 2160, 0, 0)));
        assert_eq!(geometry("1920x1080-1920+120"), Some((1920, 1080, -1920, 120)));
        assert_eq!(geometry("normal"), None);
        assert_eq!(geometry("(0x1c5)"), None);
    }

    #[test]
    fn ids_are_stable_and_unique() {
        let outs = xrandr(&xrandr_sample());
        let ids = stable_ids(&outs);
        assert_eq!(ids, ["DEL-4147-30544d4c", "HDMI-1", "DP-2", "HDMI-2"]);

        // Two of the same monitor reporting the same serial still get different ids.
        let twin = |name: &str| Output { name: name.into(), edid: edid(&dell_edid()), ..Default::default() };
        assert_eq!(stable_ids(&[twin("DP-1"), twin("DP-2")]), ["DEL-4147-30544d4c@DP-1", "DEL-4147-30544d4c@DP-2"]);

        let named = Output { name: "DP-3".into(), make: "Dell Inc.".into(), model: "DELL U2515H".into(), serial: "9X2VY5170YJL".into(), ..Default::default() };
        assert_eq!(stable_ids(&[named]), ["Dell Inc.-DELL U2515H-9X2VY5170YJL"]);
    }

    #[test]
    fn writes_xrandr_arguments() {
        let wants = [
            Want { name: "DP-1".into(), on: true, x: 0, y: 0, mode: Some("0x1c5".into()), rotation: 0, scale: 1.0, primary: true },
            Want { name: "HDMI-1".into(), on: true, x: 3840, y: 0, mode: None, rotation: 90, scale: 1.0, primary: false },
            Want { name: "DP-2".into(), on: false, x: 0, y: 0, mode: None, rotation: 0, scale: 1.0, primary: false },
        ];
        assert_eq!(
            xrandr_args(&wants),
            ["--output", "DP-1", "--mode", "0x1c5", "--pos", "0x0", "--rotate", "normal", "--primary", "--output", "HDMI-1", "--auto", "--pos", "3840x0", "--rotate", "left", "--output", "DP-2", "--off"]
        );
    }

    const WLR: &str = r#"DP-1 "Dell Inc. DELL U2720Q 7XJ2Q13 (DP-1)"
  Make: Dell Inc.
  Model: DELL U2720Q
  Serial: 7XJ2Q13
  Physical size: 600x340 mm
  Enabled: yes
  Modes:
    3840x2160 px, 59.997002 Hz (preferred, current)
    2560x1440 px, 59.951000 Hz
    1920x1080 px, 60.000000 Hz
  Position: 0,0
  Transform: normal
  Scale: 1.500000
  Adaptive Sync: disabled
HDMI-A-1 "Sony SONY TV 0x00000101 (HDMI-A-1)"
  Physical size: 1210x680 mm
  Enabled: no
  Modes:
    3840x2160 px, 60.000000 Hz (preferred)
    1920x1080 px, 60.000000 Hz
eDP-1 "Unknown 0x095F Unknown (eDP-1)"
  Make: Unknown
  Model: 0x095F
  Serial: Unknown
  Enabled: yes
  Modes:
    1920x1200 px, 60.001999 Hz (preferred, current)
  Position: 2560,0
  Transform: 90
  Scale: 1.000000
"#;

    #[test]
    fn reads_wlr_randr() {
        let outs = wlr_randr(WLR);
        assert_eq!(outs.len(), 3);
        let a = &outs[0];
        assert_eq!((a.name.as_str(), a.enabled, a.x, a.y, a.rotation, a.scale), ("DP-1", true, 0, 0, 0, 1.5));
        assert_eq!((a.width, a.height), (2560, 1440));
        assert_eq!((a.make.as_str(), a.model.as_str(), a.serial.as_str(), a.label.as_str()), ("Dell Inc.", "DELL U2720Q", "7XJ2Q13", "DELL U2720Q"));
        assert_eq!(a.modes.len(), 3);
        assert_eq!(a.modes[0].id, "3840x2160@59.997002Hz");
        assert!(a.modes[0].current && a.modes[0].preferred && !a.modes[1].current);
        assert!((a.modes[1].hz - 59.951).abs() < 0.0001);

        let b = &outs[1];
        assert_eq!((b.name.as_str(), b.connected, b.enabled, b.modes.len(), b.width), ("HDMI-A-1", true, false, 2, 0));
        assert_eq!(b.label, "Sony SONY TV 0x00000101 (HDMI-A-1)");

        let c = &outs[2];
        assert_eq!((c.x, c.rotation, c.width, c.height), (2560, 90, 1200, 1920));
        assert_eq!((c.make.as_str(), c.serial.as_str()), ("", ""));
    }

    #[test]
    fn writes_wlr_arguments() {
        let wants = [
            Want { name: "DP-1".into(), on: true, x: 0, y: 0, mode: Some("3840x2160@59.997002Hz".into()), rotation: 0, scale: 1.5, primary: true },
            Want { name: "eDP-1".into(), on: true, x: 2560, y: 0, mode: None, rotation: 90, scale: 1.0, primary: false },
            Want { name: "HDMI-A-1".into(), on: false, x: 0, y: 0, mode: None, rotation: 0, scale: 1.0, primary: false },
        ];
        assert_eq!(
            wlr_args(&wants),
            [
                "--output", "DP-1", "--on", "--mode", "3840x2160@59.997002Hz", "--pos", "0,0", "--transform", "normal", "--scale", "1.5", "--output", "eDP-1", "--on", "--preferred", "--pos", "2560,0", "--transform", "90",
                "--scale", "1", "--output", "HDMI-A-1", "--off"
            ]
        );
    }

    const KSCREEN: &str = r#"{
  "outputs": [
    {
      "clones": [], "connected": true, "currentModeId": "1", "enabled": true, "followPreferredMode": false,
      "icon": "", "id": 1, "name": "DP-1", "pos": { "x": 0, "y": 0 }, "preferredModes": ["1"], "priority": 1,
      "modes": [
        { "id": "1", "name": "3440x1440@60", "refreshRate": 59.97299957275391, "size": { "height": 1440, "width": 3440 } },
        { "id": "2", "name": "1920x1080@60", "refreshRate": 60, "size": { "height": 1080, "width": 1920 } }
      ],
      "replicationSource": 0, "rotation": 1, "scale": 1, "size": { "height": 1440, "width": 3440 }, "sizeMM": { "height": 340, "width": 800 }, "type": 14
    },
    {
      "clones": [], "connected": true, "currentModeId": "7", "enabled": true, "id": 2, "name": "HDMI-A-1",
      "pos": { "x": 3440, "y": 0 }, "preferredModes": ["7"], "priority": 2,
      "modes": [ { "id": "7", "name": "2560x1440@60", "refreshRate": 59.951, "size": { "height": 1440, "width": 2560 } } ],
      "rotation": 8, "scale": 1.25, "size": { "height": 1440, "width": 2560 }
    },
    {
      "connected": true, "currentModeId": "", "enabled": false, "id": 3, "name": "DP-2", "pos": { "x": 0, "y": 0 },
      "preferredModes": ["3"], "priority": 0,
      "modes": [ { "id": "3", "name": "1920x1080@60", "refreshRate": 60, "size": { "height": 1080, "width": 1920 } } ],
      "rotation": 1, "scale": 1, "size": { "height": 0, "width": 0 }
    }
  ],
  "screen": { "currentSize": { "height": 2048, "width": 5488 }, "id": 0 }
}"#;

    #[test]
    fn reads_kscreen() {
        let outs = kscreen(KSCREEN).unwrap();
        assert_eq!(outs.len(), 3);
        assert_eq!((outs[0].name.as_str(), outs[0].primary, outs[0].enabled, outs[0].width, outs[0].height), ("DP-1", true, true, 3440, 1440));
        assert_eq!(outs[0].modes.len(), 2);
        assert!(outs[0].modes[0].current && outs[0].modes[0].preferred);
        assert_eq!((outs[1].x, outs[1].rotation, outs[1].scale, outs[1].primary), (3440, 270, 1.25, false));
        assert_eq!((outs[1].width, outs[1].height), (1152, 2048));
        assert_eq!((outs[2].enabled, outs[2].width), (false, 0));
        assert_eq!(outs[2].best_mode().unwrap().id, "3");
        assert!(kscreen("not json").is_err());
    }

    #[test]
    fn writes_kscreen_arguments() {
        let wants = [
            Want { name: "DP-1".into(), on: true, x: 0, y: 0, mode: Some("1".into()), rotation: 0, scale: 1.0, primary: true },
            Want { name: "HDMI-A-1".into(), on: true, x: 3440, y: 0, mode: None, rotation: 270, scale: 1.25, primary: false },
            Want { name: "DP-2".into(), on: false, x: 0, y: 0, mode: None, rotation: 0, scale: 1.0, primary: false },
        ];
        assert_eq!(
            kscreen_args(&wants),
            [
                "output.DP-1.enable", "output.DP-1.mode.1", "output.DP-1.position.0,0", "output.DP-1.rotation.none", "output.DP-1.scale.1", "output.DP-1.primary", "output.HDMI-A-1.enable", "output.HDMI-A-1.position.3440,0",
                "output.HDMI-A-1.rotation.right", "output.HDMI-A-1.scale.1.25", "output.DP-2.disable"
            ]
        );
    }

    const MUTTER: &str = r#"(uint32 7, [(('DP-1', 'DEL', 'DELL U2720Q', '7XJ2Q13'), [('3840x2160@59.997', 3840, 2160, 59.996623992919922, 2.0, [1.0, 1.25, 1.5, 1.75, 2.0], {'is-current': <true>, 'is-preferred': <true>}), ('1920x1080@60.000', 1920, 1080, 60.0, 1.0, [1.0, 1.25], @a{sv} {})], {'is-builtin': <false>, 'display-name': <'Dell Inc. 27"'>, 'is-for-lease': <false>}), (('eDP-1', 'BOE', '0x095f', '0x00000000'), [('1920x1200@60.002', 1920, 1200, 60.001998901367188, 1.0, [1.0, 1.25, 1.5], {'is-current': <true>, 'is-preferred': <true>})], {'is-builtin': <true>, 'display-name': <"Built-in display">}), (('HDMI-1', 'SNY', 'SONY TV', '0x01010101'), [('3840x2160@60.000', 3840, 2160, 60.0, 2.0, [1.0, 2.0], {'is-preferred': <true>})], {'display-name': <'Sony 55"'>})], [(0, 0, 2.0, uint32 0, true, [('DP-1', 'DEL', 'DELL U2720Q', '7XJ2Q13')], @a{sv} {}), (1920, 0, 1.0, uint32 1, false, [('eDP-1', 'BOE', '0x095f', '0x00000000')], @a{sv} {})], {'layout-mode': <uint32 1>, 'supports-changing-layout-mode': <true>, 'global-scale-required': <false>})"#;

    #[test]
    fn reads_gvariant_text() {
        assert_eq!(gvariant("(uint32 5, 'a')"), Some(Gv::List(vec![Gv::Num(5.0), Gv::Str("a".into())])));
        assert_eq!(gvariant("@a{sv} {}"), Some(Gv::Dict(Vec::new())));
        assert_eq!(gvariant(r#"{'k': <'it\'s'>, "q": <-1.5>}"#), Some(Gv::Dict(vec![(Gv::Str("k".into()), Gv::Str("it's".into())), (Gv::Str("q".into()), Gv::Num(-1.5))])));
        assert_eq!(gvariant("[true, false]"), Some(Gv::List(vec![Gv::Bool(true), Gv::Bool(false)])));
        assert_eq!(gvariant("()"), Some(Gv::List(Vec::new())));
        assert_eq!(gvariant("('unfinished"), None);
        assert_eq!(gvariant(""), None);
    }

    #[test]
    fn reads_mutter_state() {
        let (serial, outs) = mutter_state(MUTTER).unwrap();
        assert_eq!(serial, 7);
        assert_eq!(outs.len(), 3);
        let a = &outs[0];
        assert_eq!((a.name.as_str(), a.enabled, a.primary, a.scale, a.rotation), ("DP-1", true, true, 2.0, 0));
        assert_eq!((a.width, a.height), (1920, 1080));
        assert_eq!(a.label, "Dell Inc. 27\"");
        assert_eq!(a.modes[0].scales, [1.0, 1.25, 1.5, 1.75, 2.0]);
        assert_eq!(a.modes[0].preferred_scale, Some(2.0));
        assert!(a.modes[0].current && !a.modes[1].current);
        let b = &outs[1];
        assert_eq!((b.x, b.rotation, b.width, b.height, b.primary), (1920, 90, 1200, 1920, false));
        assert_eq!(b.label, "Built-in display");
        let c = &outs[2];
        assert_eq!((c.connected, c.enabled, c.modes.len()), (true, false, 1));
        assert!(mutter_state("nonsense").is_err());
    }

    #[test]
    fn writes_mutter_config() {
        let wants = [
            Want { name: "DP-1".into(), on: true, x: 0, y: 0, mode: Some("3840x2160@59.997".into()), rotation: 0, scale: 2.0, primary: true },
            Want { name: "eDP-1".into(), on: true, x: 1920, y: 0, mode: Some("1920x1200@60.002".into()), rotation: 90, scale: 1.25, primary: false },
            Want { name: "HDMI-1".into(), on: false, x: 0, y: 0, mode: None, rotation: 0, scale: 1.0, primary: false },
        ];
        let text = mutter_config(&wants);
        assert_eq!(text, "[(0, 0, 2.0, 0, true, [('DP-1', '3840x2160@59.997', {})]), (1920, 0, 1.25, 1, false, [('eDP-1', '1920x1200@60.002', {})])]");
        // What is written must be readable by the same rules it will be read with.
        assert_eq!(gvariant(&text).unwrap().list().len(), 2);
        assert_eq!(gv_quote("a'b\\c"), r"'a\'b\\c'");
    }

    const DETECT: &str = "Display 1
   I2C bus:  /dev/i2c-6
   DRM connector:           card0-DP-1
   EDID synopsis:
      Mfg id:               DEL - Dell Inc.
      Model:                DELL U2720Q
      Product code:         16711  (0x4147)
      Serial number:        7XJ2Q13
      Binary serial number: 810831180 (0x30544d4c)
      Manufacture year:     2020,  Week: 12
   VCP version:         2.1

Invalid display
   I2C bus:  /dev/i2c-3
   DRM connector:           card0-eDP-1
   EDID synopsis:
      Mfg id:               BOE - UNK
      Model:
      Product code:         2399  (0x095f)
      Serial number:
      Binary serial number: 0 (0x00000000)
      Manufacture year:     2019,  Week: 1
   This is an eDP laptop display. Laptop displays do not support DDC/CI.

Display 2
   I2C bus:  /dev/i2c-12
   DRM connector:           card0-HDMI-A-1
   EDID synopsis:
      Mfg id:               DEL - Dell Inc.
      Model:                DELL U2515H
      Product code:         53320  (0xd048)
      Serial number:        9X2VY5170YJL
      Binary serial number: 810109260 (0x3049494c)
      Manufacture year:     2015,  Week: 7
   VCP version:         2.1
";

    #[test]
    fn reads_ddcutil_detect() {
        let found = ddcutil_detect(DETECT);
        assert_eq!(found.len(), 2);
        assert_eq!(found[0], DdcDisplay { bus: 6, connector: "card0-DP-1".into(), maker: "DEL".into(), model: "DELL U2720Q".into(), product: 0x4147, serial: 0x30544d4c });
        assert_eq!((found[1].bus, found[1].connector.as_str(), found[1].product), (12, "card0-HDMI-A-1", 0xd048));
        assert!(ddcutil_detect("No displays found.\n").is_empty());
        // The shorter form older versions print.
        let old = ddcutil_detect("Display 1\n   I2C bus:             /dev/i2c-7\n   EDID synopsis:\n      Mfg id:           ACR\n      Model:            Acer X243W\n      Serial number:    LAG040064310\n      Manufacture year: 2007\n   VCP version:         2.1\n");
        assert_eq!(old, [DdcDisplay { bus: 7, maker: "ACR".into(), model: "Acer X243W".into(), ..Default::default() }]);
    }

    #[test]
    fn matches_ddc_monitors_to_outputs() {
        let found = ddcutil_detect(DETECT);
        let outs = xrandr(&xrandr_sample());
        // By connector name where it agrees, by the X11 spelling of it where it does not.
        assert_eq!(ddc_match(&found[0], &outs), Some(0));
        assert_eq!(ddc_match(&found[1], &outs), Some(1));
        // By what the monitor says about itself when the connector names have nothing in common.
        let renamed = [Output { name: "DisplayPort-0".into(), edid: edid(&dell_edid()), ..Default::default() }];
        let lost = DdcDisplay { connector: String::new(), ..found[0].clone() };
        assert_eq!(ddc_match(&lost, &renamed), Some(0));
        assert_eq!(ddc_match(&found[1], &renamed), None);
        // An older ddcutil gives no numbers, only the maker and the model name.
        let old = DdcDisplay { bus: 7, maker: "DEL".into(), model: "DELL U2720Q".into(), ..Default::default() };
        assert_eq!(ddc_match(&old, &renamed), Some(0));
        let other = DdcDisplay { model: "DELL U2515H".into(), ..old };
        assert_eq!(ddc_match(&other, &renamed), None);
    }

    #[test]
    fn reads_ddcutil_capabilities() {
        let full = "Model: U2720Q
MCCS version: 2.1
Commands:
   Op Code: 01 (VCP Request)
   Op Code: 02 (VCP Response)
VCP Features:
   Feature: 02 (New control value)
   Feature: 14 (Select color preset)
      Values:
         01: sRGB
         05: 6500 K
   Feature: 60 (Input Source)
      Values:
         0f: DisplayPort-1
         11: HDMI-1
         1b: Unrecognized value
   Feature: D6 (Power mode)
      Values:
         01: DPM: On,  DPMS: Off
         04: DPM: Off, DPMS: Off
";
        assert_eq!(ddcutil_caps(full), (Some("U2720Q".to_string()), vec![0x0f, 0x11, 0x1b]));

        let unnamed = "Model: Not specified\nVCP Features:\n   Feature: 60 (Input Source)\n      Values: 0F 10 11 12 (interpretation unavailable)\n   Feature: 62 (Audio speaker volume)\n";
        assert_eq!(ddcutil_caps(unnamed).1, vec![0x0f, 0x10, 0x11, 0x12]);

        let raw = "Unparsed capabilities string: (prot(monitor)type(LCD)model(U2515H)cmds(01 02 03 07 0C E3 F3)vcp(02 04 05 10 12 14(05 08 0B 0C) 60(0F 10 11 12) AA(01 02) D6(01 04 05))mccs_ver(2.1))";
        assert_eq!(ddcutil_caps(raw), (Some("U2515H".to_string()), vec![0x0f, 0x10, 0x11, 0x12]));
        assert_eq!(ddcutil_caps(""), (None, vec![]));
    }

    #[test]
    fn reads_raw_capabilities() {
        let dell = "(prot(monitor)type(LCD)model(P3421W)cmds(01 02 03 07 0C E3 F3)vcp(02 04 05 08 10 12 14(05 08 0B 0C) 16 18 1A 52 60(1B 0F 11) AA(01 02) D6(01 04 05) DC(00 03 05))mswhql(1)asset_eep(40)mccs_ver(2.1))";
        assert_eq!(raw_caps(dell), (Some("P3421W".to_string()), vec![0x1b, 0x0f, 0x11]));
        // Input list first in the bracket, and no model.
        assert_eq!(raw_caps("(vcp(60(0F 11) 62))"), (None, vec![0x0f, 0x11]));
        // 60 with no list of its own is not a list of inputs.
        assert_eq!(raw_caps("(model(X)vcp(10 60 62))"), (Some("X".to_string()), vec![]));
        assert_eq!(raw_caps(""), (None, vec![]));
    }

    #[test]
    fn wraps_and_unwraps_ddc_messages() {
        // "What is setting 0x60?" as every DDC tool sends it.
        assert_eq!(ddc_packet(&[0x01, 0x60]), vec![0x82, 0x01, 0x60, 0xDC]);
        // "Set 0x60 to 0x0F."
        assert_eq!(ddc_packet(&[0x03, 0x60, 0x00, 0x0F]), vec![0x84, 0x03, 0x60, 0x00, 0x0F, 0xD7]);

        // A monitor answering that input (0x60) is 0x0F out of 0x12, with the spare byte a read returns.
        let mut reply = vec![0x6E, 0x88, 0x02, 0x00, 0x60, 0x00, 0x00, 0x12, 0x00, 0x0F];
        reply.push(reply.iter().fold(0x50, |sum, b| sum ^ b));
        reply.push(0x00);
        let answer = ddc_reply(&reply).unwrap();
        assert_eq!(ddc_value(&answer, 0x60), Some((0x0F, 0x12)));
        // Asked about one setting, answered about another: not an answer.
        assert_eq!(ddc_value(&answer, 0xD6), None);
        // The monitor says it has no such setting.
        assert_eq!(ddc_value(&[0x02, 0x01, 0x60, 0x00, 0x00, 0x00, 0x00, 0x00], 0x60), None);

        // One wrong bit and the whole answer is refused.
        let mut bad = reply.clone();
        bad[9] ^= 1;
        assert_eq!(ddc_reply(&bad), None);
        // "Nothing to say", all zeros, and a cut-off answer.
        assert_eq!(ddc_reply(&[0x6E, 0x80, 0xBE]), None);
        assert_eq!(ddc_reply(&[0; 12]), None);
        assert_eq!(ddc_reply(&reply[..6]), None);
        assert_eq!(ddc_reply(&[]), None);
    }

    #[test]
    fn reads_capabilities_in_pieces() {
        assert_eq!(ddc_caps_piece(&[0xE3, 0x00, 0x20, b'v', b'c', b'p'], 0x20), Some(&b"vcp"[..]));
        // The end: the right place, and no more letters.
        assert_eq!(ddc_caps_piece(&[0xE3, 0x01, 0x00], 0x100), Some(&b""[..]));
        // A piece from somewhere else in the text must not be joined on.
        assert_eq!(ddc_caps_piece(&[0xE3, 0x00, 0x00, b'('], 0x20), None);
        assert_eq!(ddc_caps_piece(&[0x02, 0x00, 0x20], 0x20), None);
    }

    #[test]
    fn reads_ddcutil_values() {
        assert_eq!(ddcutil_value("VCP 60 SNC x0f\n"), Some(0x0f));
        assert_eq!(ddcutil_value("VCP D6 SNC x01\n"), Some(1));
        assert_eq!(ddcutil_value("VCP 60 CNC x00 x00 x00 x1b\n"), Some(0x1b));
        assert_eq!(ddcutil_value("VCP 10 C 50 100\n"), Some(50));
        assert_eq!(ddcutil_value("VCP 60 ERR\n"), None);
        assert_eq!(ddcutil_value("Display not found\n"), None);
    }

    const SINKS: &str = "Sink #52
\tState: SUSPENDED
\tName: alsa_output.pci-0000_00_1f.3.analog-stereo
\tDescription: Built-in Audio Analog Stereo
\tDriver: PipeWire
\tSample Specification: s32le 2ch 48000Hz
\tProperties:
\t\talsa.card_name = \"HDA Intel PCH\"
\t\tdevice.description = \"Built-in Audio\"
\tPorts:
\t\tanalog-output-speaker: Speakers (type: Speaker, priority: 10000, availability unknown)
\tActive Port: analog-output-speaker

Sink #87
\tState: RUNNING
\tName: alsa_output.pci-0000_01_00.1.hdmi-stereo
\tDescription: SONY TV (HDMI)
\tDriver: PipeWire
\tPorts:
\t\thdmi-output-0: HDMI / DisplayPort (type: HDMI, priority: 5900, available)
";

    #[test]
    fn reads_pactl() {
        assert_eq!(
            pactl_sinks(SINKS),
            [("alsa_output.pci-0000_00_1f.3.analog-stereo".to_string(), "Built-in Audio Analog Stereo".to_string()), ("alsa_output.pci-0000_01_00.1.hdmi-stereo".to_string(), "SONY TV (HDMI)".to_string())]
        );
        let info = "Server String: /run/user/1000/pulse/native\nServer Name: PulseAudio (on PipeWire 1.0.5)\nDefault Sink: alsa_output.pci-0000_01_00.1.hdmi-stereo\nDefault Source: alsa_input.usb-mic\n";
        assert_eq!(pactl_default(info).as_deref(), Some("alsa_output.pci-0000_01_00.1.hdmi-stereo"));
        assert_eq!(pactl_default("Server Name: x\n"), None);
        assert_eq!(pactl_playing("143\t87\t142\tPipeWire\tfloat32le 2ch 48000Hz\n150\t87\t149\tPipeWire\ts16le 2ch 44100Hz\n"), ["143", "150"]);
        assert!(pactl_playing("").is_empty());
    }

    #[test]
    fn names_connectors() {
        assert_eq!(connector_kind("eDP-1"), "Built-in");
        assert_eq!(connector_kind("HDMI-A-1"), "HDMI");
        assert_eq!(connector_kind("DisplayPort-0"), "DisplayPort");
        assert_eq!(connector_kind("DP-3"), "DisplayPort");
        assert_eq!(connector_kind("DVI-D-0"), "DVI");
        assert_eq!(connector_kind("Virtual-1"), "Other");
    }

    #[test]
    fn writes_bmp() {
        // Two pixels wide, two high: top row red then green, bottom row blue then white.
        let px = [255, 0, 0, 0, 0, 255, 0, 0, 0, 0, 255, 0, 255, 255, 255, 0];
        let f = bmp(&px, 2, 2);
        assert_eq!(f.len(), 54 + 16);
        assert_eq!(&f[..2], b"BM");
        // The bottom row comes first, in blue green red order, padded to four bytes.
        assert_eq!(&f[54..62], &[255, 0, 0, 255, 255, 255, 0, 0]);
        assert_eq!(&f[62..70], &[0, 0, 255, 0, 255, 0, 0, 0]);
    }
}
