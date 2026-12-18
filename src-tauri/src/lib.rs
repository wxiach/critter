use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const SAVE_FILE_NAME: &str = "critter-save.json";
const PET_WINDOW_LABEL: &str = "pet";
const HOMESTEAD_WINDOW_LABEL: &str = "homestead";

pub struct PetShellState {
    click_through: AtomicBool,
}

impl Default for PetShellState {
    fn default() -> Self {
        Self {
            click_through: AtomicBool::new(false),
        }
    }
}

fn save_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("failed to create app data dir: {e}"))?;
    Ok(dir.join(SAVE_FILE_NAME))
}

fn show_or_create_homestead(app: &AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(HOMESTEAD_WINDOW_LABEL) {
        let _ = window.unminimize();
        window
            .show()
            .map_err(|e| format!("failed to show homestead window: {e}"))?;
        let _ = window.set_focus();
        return Ok(());
    }

    let window = WebviewWindowBuilder::new(
        app,
        HOMESTEAD_WINDOW_LABEL,
        WebviewUrl::App("index.html?window=homestead".into()),
    )
    .title("Critter Homestead")
    .inner_size(960.0, 640.0)
    .min_inner_size(800.0, 540.0)
    .resizable(true)
    .decorations(true)
    .transparent(false)
    .center()
    .build()
    .map_err(|e| format!("failed to build homestead window: {e}"))?;

    let _ = window.show();
    let _ = window.set_focus();
    Ok(())
}

fn toggle_pet_visibility(app: &AppHandle) -> Result<(), String> {
    if let Some(pet) = app.get_webview_window(PET_WINDOW_LABEL) {
        let visible = pet.is_visible().unwrap_or(true);
        if visible {
            pet.hide()
                .map_err(|e| format!("failed to hide pet window: {e}"))?;
        } else {
            let _ = pet.unminimize();
            pet.show()
                .map_err(|e| format!("failed to show pet window: {e}"))?;
            let _ = pet.set_focus();
        }
    }
    Ok(())
}

fn apply_pet_click_through(
    app: &AppHandle,
    shell_state: &PetShellState,
    ignore: bool,
) -> Result<(), String> {
    shell_state.click_through.store(ignore, Ordering::SeqCst);
    if let Some(pet) = app.get_webview_window(PET_WINDOW_LABEL) {
        pet.set_ignore_cursor_events(ignore)
            .map_err(|e| format!("failed to set pet click-through: {e}"))?;
        let _ = pet.emit("pet-click-through-changed", ignore);
    }
    Ok(())
}

#[tauri::command]
fn load_save(app: AppHandle) -> Result<Option<serde_json::Value>, String> {
    let path = save_file_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("failed to read save file: {e}"))?;
    if raw.trim().is_empty() {
        return Ok(None);
    }
    let parsed: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("failed to parse save JSON: {e}"))?;
    Ok(Some(parsed))
}

#[tauri::command]
fn persist_save(
    app: AppHandle,
    window: WebviewWindow,
    state: serde_json::Value,
) -> Result<(), String> {
    let path = save_file_path(&app)?;
    let pretty = serde_json::to_string_pretty(&state)
        .map_err(|e| format!("failed to serialize save JSON: {e}"))?;

    let tmp_path = path.with_extension("json.tmp");
    if fs::write(&tmp_path, &pretty).is_ok() {
        if fs::rename(&tmp_path, &path).is_err() {
            fs::write(&path, &pretty).map_err(|e| format!("failed to write save file: {e}"))?;
            let _ = fs::remove_file(&tmp_path);
        }
    } else {
        fs::write(&path, &pretty).map_err(|e| format!("failed to write save file: {e}"))?;
    }

    // Broadcast updated state to all other windows so Pet and Homestead stay in lockstep.
    let caller_label = window.label();
    for (label, target) in app.webview_windows() {
        if label != caller_label {
            let _ = target.emit("save-updated", &state);
        }
    }

    Ok(())
}

#[tauri::command]
fn open_homestead_window(app: AppHandle) -> Result<(), String> {
    show_or_create_homestead(&app)
}

#[tauri::command]
fn hide_pet_window(app: AppHandle) -> Result<(), String> {
    if let Some(pet) = app.get_webview_window(PET_WINDOW_LABEL) {
        pet.hide()
            .map_err(|e| format!("failed to hide pet window: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn set_pet_click_through(
    app: AppHandle,
    shell_state: State<'_, PetShellState>,
    ignore: bool,
) -> Result<(), String> {
    apply_pet_click_through(&app, &shell_state, ignore)
}

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let toggle_pet_item = MenuItem::with_id(
        app,
        "toggle_pet",
        "显示 / 隐藏桌宠 (Show/Hide Pet)",
        true,
        None::<&str>,
    )?;
    let open_homestead_item = MenuItem::with_id(
        app,
        "open_homestead",
        "进入田园农庄 (Open Homestead)",
        true,
        None::<&str>,
    )?;
    let toggle_dnd_item = MenuItem::with_id(
        app,
        "toggle_click_through",
        "切换点击穿透勿扰 (Toggle Click-Through)",
        true,
        None::<&str>,
    )?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "退出 Critter (Quit)", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &toggle_pet_item,
            &open_homestead_item,
            &toggle_dnd_item,
            &separator,
            &quit_item,
        ],
    )?;

    let mut tray_builder = TrayIconBuilder::with_id("critter-tray")
        .menu(&menu)
        .tooltip("Critter · 橡果小精灵")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "toggle_pet" => {
                let _ = toggle_pet_visibility(app);
            }
            "open_homestead" => {
                let _ = show_or_create_homestead(app);
            }
            "toggle_click_through" => {
                let shell_state = app.state::<PetShellState>();
                let next = !shell_state.click_through.load(Ordering::SeqCst);
                let _ = apply_pet_click_through(app, &shell_state, next);
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(pet) = app.get_webview_window(PET_WINDOW_LABEL) {
                    let _ = pet.unminimize();
                    let _ = pet.show();
                    let _ = pet.set_focus();
                }
            }
        });

    if let Some(icon) = app.default_window_icon() {
        tray_builder = tray_builder.icon(icon.clone());
    }

    tray_builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(PetShellState::default())
        .setup(|app| {
            setup_tray(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_save,
            persist_save,
            open_homestead_window,
            hide_pet_window,
            set_pet_click_through
        ])
        .run(tauri::generate_context!())
        .expect("error while running Critter Tauri application");
}
