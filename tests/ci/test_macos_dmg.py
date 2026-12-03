"""Filesystem/command regressions. Real hdiutil/lipo/codesign run on macOS CI."""

import importlib.util
from pathlib import Path
import plistlib
import subprocess
import tempfile
import unittest

script = Path(__file__).resolve().parents[2] / "scripts" / "verify_macos_dmg.py"
spec = importlib.util.spec_from_file_location("verify_macos_dmg", script)
verify = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verify)


class DmgVerificationTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="dotpet-test-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.image = self.root / "Dotpet_1.0.3_universal.dmg"
        self.image.write_bytes(b"test disk image")
        self.commands = []
        self.fail = None
        self.detach_busy = False
        self.mount = None
        self.app_count = 1
        self.missing_binary = False
        self.info = {
            "CFBundleIdentifier": "com.dotpet.desktop",
            "CFBundleShortVersionString": "1.0.3",
            "CFBundleExecutable": "Actual Pet Executable",
        }

    def run_command(self, command, **options):
        self.commands.append(command)
        self.assertTrue(options["capture_output"])
        if command[:2] == ["hdiutil", "attach"]:
            self.assertIn("-readonly", command)
            self.mount = Path(command[command.index("-mountpoint") + 1])
            for index in range(self.app_count):
                app = self.mount / ("Actual Pet.app" if index == 0 else "Other.app")
                binary = app / "Contents" / "MacOS" / "Actual Pet Executable"
                binary.parent.mkdir(parents=True)
                if not self.missing_binary:
                    binary.write_bytes(b"binary")
                    binary.chmod(0o755)
                (app / "Contents" / "Info.plist").write_bytes(plistlib.dumps(self.info, fmt=plistlib.FMT_BINARY))
        failure = command[0] == self.fail or (
            self.detach_busy and command[:2] == ["hdiutil", "detach"] and "-force" not in command
        )
        return subprocess.CompletedProcess(command, 1 if failure else 0, "", "test failure" if failure else "")

    def verify(self):
        return verify.verify_dmg(self.image, "1.0.3", "com.dotpet.desktop", run=self.run_command)

    def test_verifies_final_dmg_without_temporary_build_app_or_fixed_executable_name(self):
        result = self.verify()
        self.assertFalse((self.root / "bundle" / "macos").exists())
        self.assertEqual(result["application"], "Actual Pet.app")
        self.assertEqual(result["executable"], "Actual Pet Executable")
        binary = self.mount / "Actual Pet.app" / "Contents" / "MacOS" / "Actual Pet Executable"
        self.assertIn(["lipo", str(binary), "-verify_arch", "x86_64", "arm64"], self.commands)
        self.assertIn(["codesign", "--verify", "--deep", "--strict", "--verbose=2", str(self.mount / "Actual Pet.app")], self.commands)
        self.assertEqual(self.commands[-1], ["hdiutil", "detach", str(self.mount)])
        self.assertFalse(self.mount.exists())

    def test_missing_architecture_fails_verification_and_detaches(self):
        self.fail = "lipo"
        with self.assertRaisesRegex(RuntimeError, "lipo failed"):
            self.verify()
        self.assertEqual(self.commands[-1][:2], ["hdiutil", "detach"])
        self.assertFalse(any(command[0] == "codesign" for command in self.commands))

    def test_invalid_signature_fails_verification_and_detaches(self):
        self.fail = "codesign"
        with self.assertRaisesRegex(RuntimeError, "codesign failed"):
            self.verify()
        self.assertEqual(self.commands[-1][:2], ["hdiutil", "detach"])

    def test_wrong_application_identity_or_version_is_rejected(self):
        for key in ("CFBundleIdentifier", "CFBundleShortVersionString"):
            with self.subTest(key=key):
                previous = self.info[key]
                self.info[key] = "wrong"
                with self.assertRaisesRegex(RuntimeError, "does not match"):
                    self.verify()
                self.assertEqual(self.commands[-1][:2], ["hdiutil", "detach"])
                self.info[key] = previous

    def test_missing_or_ambiguous_application_is_rejected(self):
        for count in (0, 2):
            with self.subTest(count=count):
                self.app_count = count
                with self.assertRaisesRegex(RuntimeError, "exactly one application"):
                    self.verify()
                self.assertEqual(self.commands[-1][:2], ["hdiutil", "detach"])

    def test_missing_executable_and_unsafe_metadata_are_rejected(self):
        self.missing_binary = True
        with self.assertRaisesRegex(RuntimeError, "missing or not executable"):
            self.verify()
        self.missing_binary = False
        self.info["CFBundleExecutable"] = "../../outside"
        with self.assertRaisesRegex(RuntimeError, "Invalid CFBundleExecutable"):
            self.verify()

    def test_busy_volume_is_detached_with_force(self):
        self.detach_busy = True
        self.verify()
        self.assertEqual(self.commands[-1], ["hdiutil", "detach", "-force", str(self.mount)])

    def test_missing_empty_or_stale_installers_fail_before_mounting(self):
        self.assertEqual(verify.find_dmg(self.root, "Dotpet", "1.0.3"), self.image)
        stale = self.root / "Dotpet_1.0.2_universal.dmg"
        stale.write_bytes(b"old")
        with self.assertRaisesRegex(RuntimeError, "Expected one nonempty DMG"):
            verify.find_dmg(self.root, "Dotpet", "1.0.3")
        stale.unlink()
        self.image.write_bytes(b"")
        with self.assertRaisesRegex(RuntimeError, "nonempty"):
            verify.find_dmg(self.root, "Dotpet", "1.0.3")
        self.image.unlink()
        with self.assertRaisesRegex(RuntimeError, "found: none"):
            verify.find_dmg(self.root, "Dotpet", "1.0.3")


if __name__ == "__main__":
    unittest.main()
