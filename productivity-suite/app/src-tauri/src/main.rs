#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(target_os = "linux")]
    let floating_ext_id: Option<String> = {
        let args: Vec<String> = std::env::args().collect();
        args.windows(2)
            .find(|w| w[0] == "--float-window")
            .map(|w| w[1].clone())
            .filter(|id| !id.trim().is_empty())
    };

    #[cfg(target_os = "linux")]
    if floating_ext_id.is_none() {
        let args: Vec<String> = std::env::args().collect();
        let action = if args.iter().any(|a| a == "--history" || a == "--clipboard" || a == "history" || a == "clipboard") {
            "history"
        } else if args.iter().any(|a| a == "--ask-selection" || a == "--ask" || a == "ask") {
            "ask-selection"
        } else if args.iter().any(|a| a == "--new-sticky" || a == "--new-note" || a == "new-sticky") {
            "sticky-new"
        } else if args.iter().any(|a| a == "--sticky" || a == "--notes" || a == "sticky") {
            "sticky"
        } else if args.iter().any(|a| a == "--scratchpad" || a == "scratchpad") {
            "scratchpad"
        } else if args.iter().any(|a| a == "--translate" || a == "translate") {
            "translate"
        } else if args.iter().any(|a| a == "--shelf" || a == "shelf") {
            "shelf"
        } else if args.iter().any(|a| a == "--toggle" || a == "toggle") {
            "toggle"
        } else {
            "show"
        };

        // Strictly enforce a single running instance (prevents duplicate windows & tray icons).
        // If another instance already holds the kernel lock, forward the action and exit.
        if !productivity_suite_app_lib::acquire_single_instance_or_signal(action) {
            return;
        }
    }

    // 1. Bypass IBus preedit buffering so every keystroke commits immediately into Search
    //    and Scratchpad (Vietnamese Telex is handled natively inline in JS).
    // 2. Disable WebKit2GTK 4.1 DMABUF hardware renderer: prevents the notorious NVIDIA
    //    Linux X11 compositor deadlock/freeze on transparent windows with <canvas>/animations.
    #[cfg(target_os = "linux")]
    unsafe {
        std::env::set_var("GTK_IM_MODULE", "gtk-im-context-simple");
        if std::env::var_os("GDK_BACKEND").is_none() && std::env::var_os("DISPLAY").is_some() {
            std::env::set_var("GDK_BACKEND", "x11");
        }
        if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
            std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
        }
    }

    #[cfg(target_os = "linux")]
    if let Some(ext_id) = floating_ext_id {
        productivity_suite_app_lib::run_floating_window(ext_id);
        return;
    }

    productivity_suite_app_lib::run();
}
