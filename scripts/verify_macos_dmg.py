"""Verify the application shipped inside the DMG, not Tauri's temporary .app."""

import json
import os
from pathlib import Path
import plistlib
import subprocess
import sys
import tempfile


def checked(run, command):
    result = run(command, capture_output=True, text=True, timeout=120)
    if result.returncode:
        detail = (result.stderr or result.stdout).strip()
        raise RuntimeError(f"{command[0]} failed ({result.returncode}): {detail}")
    return result


def find_dmg(bundle_dir, product, version):
    images = sorted(bundle_dir.glob("*.dmg"))
    expected = bundle_dir / f"{product}_{version}_universal.dmg"
    if images != [expected] or not expected.is_file() or expected.stat().st_size == 0:
        found = ", ".join(path.name for path in images) or "none"
        raise RuntimeError(f"Expected one nonempty DMG: {expected}; found: {found}")
    return expected


def verify_dmg(image, version, identifier, run=subprocess.run):
    with tempfile.TemporaryDirectory(prefix="dotpet-dmg-") as temporary:
        mount = Path(temporary) / "volume"
        mount.mkdir()
        attached = False
        try:
            checked(run, [
                "hdiutil", "attach", "-readonly", "-nobrowse", "-noautoopen",
                "-mountpoint", str(mount), str(image.resolve()),
            ])
            attached = True
            apps = [path for path in mount.glob("*.app") if path.is_dir() and not path.is_symlink()]
            if len(apps) != 1:
                raise RuntimeError(f"Expected exactly one application inside {image.name}; found {len(apps)}")
            app = apps[0]
            with (app / "Contents" / "Info.plist").open("rb") as file:
                info = plistlib.load(file)
            if info.get("CFBundleIdentifier") != identifier:
                raise RuntimeError("The DMG application's identifier does not match tauri.conf.json")
            if info.get("CFBundleShortVersionString") != version:
                raise RuntimeError("The DMG application's version does not match this build")
            executable = info.get("CFBundleExecutable")
            if (not isinstance(executable, str) or not executable
                    or "/" in executable or "\\" in executable or executable in (".", "..")):
                raise RuntimeError("Invalid CFBundleExecutable in the DMG application's Info.plist")
            binary = app / "Contents" / "MacOS" / executable
            if (not binary.is_file() or not binary.resolve().is_relative_to(app.resolve())
                    or not os.access(binary, os.X_OK)):
                raise RuntimeError(f"Application executable is missing or not executable: {binary}")
            # Apple lipo treats every argument after -verify_arch as an architecture.
            checked(run, ["lipo", str(binary), "-verify_arch", "x86_64", "arm64"])
            checked(run, ["codesign", "--verify", "--deep", "--strict", "--verbose=2", str(app)])
            return {"image": image.name, "application": app.name, "executable": executable, "version": version}
        finally:
            if attached:
                result = run(["hdiutil", "detach", str(mount)], capture_output=True, text=True, timeout=120)
                if result.returncode:
                    checked(run, ["hdiutil", "detach", "-force", str(mount)])


def main():
    if sys.platform != "darwin":
        raise RuntimeError("DMG mounting and signature verification require a macOS runner")
    root = Path(__file__).resolve().parents[1]
    config = json.loads((root / "src-tauri" / "tauri.conf.json").read_text())
    version = os.environ.get("BUILD_VERSION")
    if not version or version != config["version"]:
        raise RuntimeError("BUILD_VERSION must match tauri.conf.json")
    bundle_dir = root / "src-tauri" / "target" / "universal-apple-darwin" / "release" / "bundle" / "dmg"
    image = find_dmg(bundle_dir, config["productName"], version)
    print(f"Verifying final installer: {image}", flush=True)
    result = verify_dmg(image, version, config["identifier"])
    print(f"Verified {result['application']}: version {version}, x86_64 + arm64, valid local signature", flush=True)


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError) as error:
        print(f"DMG verification failed: {error}", file=sys.stderr)
        sys.exit(1)
