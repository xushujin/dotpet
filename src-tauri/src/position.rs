use std::{fs, path::PathBuf, sync::mpsc, time::Duration};
use tauri::{Manager, PhysicalPosition, WebviewWindow, WindowEvent};

fn position_file(window: &WebviewWindow) -> Option<PathBuf> {
    window
        .app_handle()
        .path()
        .app_data_dir()
        .ok()
        .map(|p| p.join("pet-position.txt"))
}

fn constrain(
    position: (i32, i32),
    origin: (i32, i32),
    area: (u32, u32),
    size: (u32, u32),
) -> (i32, i32) {
    let x_max = origin
        .0
        .saturating_add(area.0.saturating_sub(size.0) as i32);
    let y_max = origin
        .1
        .saturating_add(area.1.saturating_sub(size.1) as i32);
    (
        position.0.clamp(origin.0, x_max),
        position.1.clamp(origin.1, y_max),
    )
}

pub fn restore(window: &WebviewWindow, reset: bool) {
    let saved = if reset {
        None
    } else {
        position_file(window)
            .and_then(|p| fs::read_to_string(p).ok())
            .and_then(|text| {
                let (x, y) = text.trim().split_once(',')?;
                Some((x.parse::<i32>().ok()?, y.parse::<i32>().ok()?))
            })
    };
    let monitors = window.available_monitors().unwrap_or_default();
    let monitor = saved
        .and_then(|(x, y)| {
            monitors
                .iter()
                .find(|monitor| {
                    let work = monitor.work_area();
                    x >= work.position.x
                        && y >= work.position.y
                        && i64::from(x) < i64::from(work.position.x) + i64::from(work.size.width)
                        && i64::from(y) < i64::from(work.position.y) + i64::from(work.size.height)
                })
                .cloned()
        })
        .or_else(|| window.current_monitor().ok().flatten())
        .or_else(|| monitors.first().cloned());
    let Some(monitor) = monitor else { return };
    let work = monitor.work_area();
    let scale = monitor.scale_factor();
    let width = (280.0 * scale) as u32;
    let height = (340.0 * scale) as u32;
    let origin = (work.position.x, work.position.y);
    let fallback = (
        origin
            .0
            .saturating_add(work.size.width.saturating_sub(width + 24) as i32),
        origin
            .1
            .saturating_add(work.size.height.saturating_sub(height + 24) as i32),
    );
    let position = constrain(
        saved.unwrap_or(fallback),
        origin,
        (work.size.width, work.size.height),
        (width, height),
    );
    let _ = window.set_position(PhysicalPosition::new(position.0, position.1));
}

pub fn remember(window: &WebviewWindow) {
    let Some(path) = position_file(window) else {
        return;
    };
    let (sender, receiver) = mpsc::channel::<PhysicalPosition<i32>>();
    // One worker debounces drag events, avoiding file writes on every mouse move.
    std::thread::spawn(move || {
        while let Ok(mut latest) = receiver.recv() {
            while let Ok(next) = receiver.recv_timeout(Duration::from_millis(350)) {
                latest = next;
            }
            if let Some(parent) = path.parent() {
                let _ = fs::create_dir_all(parent);
            }
            let _ = fs::write(&path, format!("{},{}", latest.x, latest.y));
        }
    });
    window.on_window_event(move |event| {
        if let WindowEvent::Moved(position) = event {
            let _ = sender.send(*position);
        }
    });
}

pub fn save_now(window: &WebviewWindow) {
    if let (Some(path), Ok(point)) = (position_file(window), window.outer_position()) {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(path, format!("{},{}", point.x, point.y));
    }
}

#[cfg(test)]
mod tests {
    use super::constrain;
    #[test]
    fn preserves_valid_position_and_recovers_disconnected_displays() {
        assert_eq!(
            constrain((500, 600), (0, 24), (1920, 1056), (280, 340)),
            (500, 600)
        );
        assert_eq!(
            constrain((3500, -900), (0, 24), (1920, 1056), (280, 340)),
            (1640, 24)
        );
    }
    #[test]
    fn supports_negative_monitor_origins_and_small_screens() {
        assert_eq!(
            constrain((-1900, 900), (-1920, 0), (1920, 1080), (280, 340)),
            (-1900, 740)
        );
        assert_eq!(
            constrain((500, 500), (0, 0), (200, 200), (280, 340)),
            (0, 0)
        );
    }
}
