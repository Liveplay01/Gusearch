// THROWAWAY SPIKE S2: Tauri 2 multiwebview shell on WebView2. Same scenario as S1, run by S2_AUTOTEST=1.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::{fs, time::Duration};
use tauri::{
    webview::WebviewBuilder, window::WindowBuilder, AppHandle, LogicalPosition, LogicalSize, Manager,
    WebviewUrl,
};

const SIDEBAR: f64 = 248.0;
const W: f64 = 1280.0;
const H: f64 = 800.0;

fn phase(name: &str) {
    let _ = fs::write("phase.txt", name);
}
async fn sleep(ms: u64) {
    tokio_sleep(ms).await
}
async fn tokio_sleep(ms: u64) {
    // tauri re-exports its runtime; use a std thread sleep wrapped for simplicity in this throwaway.
    std::thread::sleep(Duration::from_millis(ms));
}

fn add_tab(app: &AppHandle, n: usize, url: &str) {
    let win = app.get_window("main").unwrap();
    let u: tauri::Url = url.parse().unwrap();
    let b = WebviewBuilder::new(format!("tab-{n}"), WebviewUrl::External(u));
    let _ = win.add_child(b, LogicalPosition::new(SIDEBAR, 0.0), LogicalSize::new(W - SIDEBAR, H));
}

fn show_only(app: &AppHandle, n: usize, total: usize) {
    for i in 0..total {
        if let Some(wv) = app.get_webview(&format!("tab-{i}")) {
            if i == n { let _ = wv.show(); } else { let _ = wv.hide(); }
        }
    }
}

fn sleep_tab(app: &AppHandle, n: usize) {
    if let Some(wv) = app.get_webview(&format!("tab-{n}")) {
        let _ = wv.close();
    }
}

async fn scenario(app: AppHandle) {
    let urls = [
        "https://en.wikipedia.org/wiki/Web_browser", "https://news.ycombinator.com", "https://github.com",
        "https://developer.mozilla.org", "https://example.com", "https://example.org", "https://www.iana.org",
        "https://www.python.org", "https://nodejs.org", "https://www.electronjs.org",
    ];
    sleep(1500).await;
    add_tab(&app, 0, "about:blank");
    phase("blank-start");
    sleep(15000).await;
    phase("blank-measure");
    sleep(5000).await;
    // load 10 tabs (tab 0 navigates, 1..9 new)
    if let Some(wv) = app.get_webview("tab-0") {
        let _ = wv.navigate(urls[0].parse().unwrap());
    }
    for (i, u) in urls.iter().enumerate().skip(1) {
        add_tab(&app, i, u);
        show_only(&app, i, 10);
    }
    phase("ten-start");
    sleep(20000).await;
    phase("ten-measure");
    sleep(5000).await;
    show_only(&app, 0, 10);
    for i in 1..10 {
        sleep_tab(&app, i);
    }
    phase("sleep-start");
    sleep(12000).await;
    phase("sleep-measure");
    sleep(5000).await;
    // overlay test: a short-lived transparent webview created last (= on top)
    let t0 = std::time::Instant::now();
    let win = app.get_window("main").unwrap();
    let ob = WebviewBuilder::new("overlay", WebviewUrl::App("overlay.html".into())).transparent(true);
    let _ = win.add_child(ob, LogicalPosition::new(0.0, 0.0), LogicalSize::new(W, H));
    let _ = fs::write("overlay-create-ms.txt", format!("{}", t0.elapsed().as_millis()));
    phase("overlay-open");
    sleep(6000).await;
    phase("done");
    app.exit(0);
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let win = WindowBuilder::new(app, "main")
                .title("Gusearch spike S2")
                .inner_size(W, H)
                .build()?;
            let ui = WebviewBuilder::new("ui", WebviewUrl::App("ui.html".into()));
            win.add_child(ui, LogicalPosition::new(0.0, 0.0), LogicalSize::new(SIDEBAR, H))?;
            if std::env::var("S2_AUTOTEST").is_ok() {
                let h = app.handle().clone();
                tauri::async_runtime::spawn(scenario(h));
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running");
}
