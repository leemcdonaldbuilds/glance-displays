//! `glance-core list` prints what this computer can see, as JSON. Read-only.

fn main() {
    let what = std::env::args().nth(1).unwrap_or_else(|| "list".into());
    match what.as_str() {
        "list" => match glance_core::displays() {
            Ok(d) => println!("{}", serde_json::to_string_pretty(&d).unwrap()),
            Err(e) => eprintln!("could not read displays: {e}"),
        },
        "ddc" => println!("{}", serde_json::to_string_pretty(&glance_core::ddc_monitors()).unwrap()),
        // Asks the system whether it would accept turning on only the displays whose names contain
        // the given words. Changes nothing. (macOS and KDE cannot say in advance, so there this
        // only checks that the displays are connected.)
        "check" => {
            let words: Vec<String> = std::env::args().skip(2).map(|w| w.to_lowercase()).collect();
            let all = glance_core::displays().unwrap_or_default();
            let mut x = 0;
            let targets: Vec<glance_core::Target> = all
                .iter()
                .filter(|d| words.iter().any(|w| d.name.to_lowercase().contains(w)))
                .enumerate()
                .map(|(i, d)| {
                    let t = glance_core::Target { id: d.id.clone(), x, y: 0, primary: i == 0, width: None, height: None };
                    x += d.width.max(1920) as i32;
                    t
                })
                .collect();
            println!("checking a layout of {} display(s)", targets.len());
            match glance_core::apply_layout(&targets, true) {
                Ok(()) => println!("the system would accept it"),
                Err(e) => println!("the system would refuse it: {e}"),
            }
        }
        // Prints what each active display is set to and how many modes it offers. Read-only.
        "settings" => {
            for d in glance_core::displays().unwrap_or_default().iter().filter(|d| d.active) {
                match glance_core::settings(&d.id) {
                    Ok(s) => println!("{}: {}x{} @{} rot {} scale {:?} (rec {:?}, options {:?}), {} modes, top {:?}", d.name, s.current.width, s.current.height, s.current.hz, s.rotation, s.scale, s.scale_recommended, s.scales, s.modes.len(), s.modes.first()),
                    Err(e) => println!("{}: {e}", d.name),
                }
            }
        }
        // Lists sound outputs. With "same" it also re-selects the current default, which changes
        // nothing but proves the switch call works.
        "audio" => match glance_core::audio::devices() {
            Ok(list) => {
                for d in &list {
                    println!("{} {}", if d.default { "*" } else { " " }, d.name);
                }
                if std::env::args().nth(2).as_deref() == Some("same") {
                    if let Some(d) = list.iter().find(|d| d.default) {
                        println!("re-select default: {:?}", glance_core::audio::set_default(&d.id));
                    }
                }
            }
            Err(e) => println!("could not list sound devices: {e}"),
        },
        other => eprintln!("unknown command {other}. Use: list | ddc | check <name words> | settings | audio [same]"),
    }
}
