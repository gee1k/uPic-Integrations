import plistlib
import subprocess
import sys
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from build import FILES_UPLOAD_SCRIPT, REMOTE_UPLOAD_SCRIPT, build_info_plist, main


class AlfredWorkflowTests(unittest.TestCase):
    def test_plist_structure_and_connections_are_valid(self) -> None:
        data = build_info_plist()
        self.assertEqual(data["bundleid"], "com.svend.uPic.alfred")
        uids = {obj["uid"] for obj in data["objects"]}
        self.assertEqual(len(uids), len(data["objects"]))
        for src, targets in data["connections"].items():
            self.assertIn(src, uids)
            for item in targets:
                self.assertIn(item["destinationuid"], uids)
        for uid in uids:
            self.assertIn(uid, data["uidata"])

    def test_embedded_bash_scripts_pass_syntax_check(self) -> None:
        for script in (FILES_UPLOAD_SCRIPT, REMOTE_UPLOAD_SCRIPT):
            proc = subprocess.run(["/bin/bash", "-n"], input=script, text=True, capture_output=True)
            self.assertEqual(proc.returncode, 0, proc.stderr)

    def test_build_creates_valid_alfredworkflow_archive(self) -> None:
        main()
        archive = ROOT / "uPic.alfredworkflow"
        self.assertTrue(archive.exists())
        with zipfile.ZipFile(archive, "r") as zf:
            names = set(zf.namelist())
            self.assertEqual(names, {"info.plist", "icon.png"})
            parsed = plistlib.loads(zf.read("info.plist"))
            self.assertEqual(parsed["name"], "uPic")


if __name__ == "__main__":
    unittest.main()
