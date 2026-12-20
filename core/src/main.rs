//! `glance-core list` prints what this PC can see, as JSON. Read-only.

fn main() {
    let what = std::env::args().nth(1).unwrap_or_else(|| "list".into());
    match what.as_str() {
        "list" => match glance_core::displays() {
            Ok(d) => println!("{}", serde_json::to_string_pretty(&d).unwrap()),
            Err(e) => eprintln!("could not read displays: {e}"),
        },
        "ddc" => println!("{}", serde_json::to_string_pretty(&glance_core::ddc_monitors()).unwrap()),
        other => eprintln!("unknown command {other}. Use: list | ddc"),
    }
}
