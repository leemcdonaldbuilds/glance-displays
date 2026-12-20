//! `glance-core list` prints what this PC can see, as JSON. Read-only.

fn main() {
    let what = std::env::args().nth(1).unwrap_or_else(|| "list".into());
    match what.as_str() {
        "list" => match glance_core::displays() {
            Ok(d) => println!("{}", serde_json::to_string_pretty(&d).unwrap()),
            Err(e) => eprintln!("could not read displays: {e}"),
        },
        "ddc" => println!("{}", serde_json::to_string_pretty(&glance_core::ddc_monitors()).unwrap()),
        // Asks Windows whether it would accept turning on only the displays whose names contain
        // the given words. Changes nothing.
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
                Ok(()) => println!("Windows would accept it"),
                Err(e) => println!("Windows would refuse it: {e}"),
            }
        }
        other => eprintln!("unknown command {other}. Use: list | ddc | check <name words>"),
    }
}
