use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager,
};
mod position;

#[tauri::command]
fn show_home(app: tauri::AppHandle) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("小屋窗口不存在")?;
    window.show().map_err(|e| e.to_string())?;
    window.unminimize().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())
}

#[tauri::command]
fn show_pet(app: tauri::AppHandle, always_on_top: bool) -> Result<(), String> {
    let window = app.get_webview_window("pet").ok_or("桌宠窗口不存在")?;
    window
        .set_always_on_top(always_on_top)
        .map_err(|e| e.to_string())?;
    window.show().map_err(|e| e.to_string())
}

#[tauri::command]
fn pin_pet(app: tauri::AppHandle, value: bool) -> Result<(), String> {
    let window = app.get_webview_window("pet").ok_or("桌宠窗口不存在")?;
    window.set_always_on_top(value).map_err(|e| e.to_string())
}

#[tauri::command]
fn recover_pet(app: tauri::AppHandle) -> Result<(), String> {
    let pet = app.get_webview_window("pet").ok_or("桌宠窗口不存在")?;
    position::restore(&pet, true);
    pet.show().map_err(|e| e.to_string())
}

#[tauri::command]
fn hide_pet(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(home) = app.get_webview_window("main") {
        if !home.is_visible().unwrap_or(false) {
            show_home(app.clone())?;
        }
    }
    app.get_webview_window("pet")
        .ok_or("桌宠窗口不存在")?
        .hide()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    if let Some(pet) = app.get_webview_window("pet") {
        position::save_now(&pet);
    }
    app.exit(0);
}

// Native WebViews do not consistently support blob downloads. Write only to the
// user's Downloads directory, and create a new file without overwriting backups.
#[tauri::command]
async fn export_save(app: tauri::AppHandle, data: String) -> Result<String, String> {
    use std::{
        fs::OpenOptions,
        io::Write,
        time::{SystemTime, UNIX_EPOCH},
    };
    if data.len() > 256_000 {
        return Err("存档文件过大".into());
    }
    let directory = app
        .path()
        .download_dir()
        .or_else(|_| app.path().home_dir().map(|home| home.join("Downloads")))
        .map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&directory).map_err(|e| e.to_string())?;
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_millis();
    for suffix in 0..100 {
        let path = directory.join(format!("dotpet-{stamp}-{suffix}.json"));
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file) => {
                if let Err(error) = file
                    .write_all(data.as_bytes())
                    .and_then(|_| file.sync_all())
                {
                    drop(file);
                    let _ = std::fs::remove_file(&path);
                    return Err(error.to_string());
                }
                return Ok(path.to_string_lossy().into_owned());
            }
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error.to_string()),
        }
    }
    Err("无法创建新的备份文件，请重试".into())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            let _ = show_home(app.clone());
        }))
        .invoke_handler(tauri::generate_handler![
            show_pet,
            show_home,
            pin_pet,
            export_save,
            recover_pet,
            hide_pet,
            quit_app
        ])
        .setup(|app| {
            let home = MenuItem::with_id(app, "home", "打开小屋", true, None::<&str>)?;
            let pet = MenuItem::with_id(app, "pet", "显示小螃蟹", true, None::<&str>)?;
            let hide = MenuItem::with_id(app, "hide", "收起小螃蟹", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "退出 Dotpet", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&home, &pet, &hide, &quit])?;
            let mut tray = TrayIconBuilder::new()
                .tooltip("Dotpet · 小小陪伴，点点快乐")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "home" => {
                        let _ = show_home(app.clone());
                    }
                    "pet" => {
                        if let Some(window) = app.get_webview_window("pet") {
                            let _ = window.show();
                        }
                    }
                    "hide" => {
                        let _ = hide_pet(app.clone());
                    }
                    "quit" => quit_app(app.clone()),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let _ = show_home(tray.app_handle().clone());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            // Closing the cabin keeps the companion available. Quit is explicit in the tray.
            if let Some(window) = app.get_webview_window("main") {
                let handle = app.handle().clone();
                window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        // Show the companion before hiding the cabin, so it can always be reopened.
                        if let Some(pet) = handle.get_webview_window("pet") {
                            if pet.show().is_ok() {
                                if let Some(home) = handle.get_webview_window("main") {
                                    let _ = home.hide();
                                }
                            }
                        }
                    }
                });
            }
            // Restore the last position inside a connected display's work area.
            if let Some(pet) = app.get_webview_window("pet") {
                position::restore(&pet, false);
                position::remember(&pet);
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Dotpet failed to start");
}
