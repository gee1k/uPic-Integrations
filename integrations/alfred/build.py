#!/usr/bin/env python3
"""Build the official uPic.alfredworkflow package for Alfred 5+ (including Alfred 6) on macOS."""
from __future__ import annotations

import plistlib
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WORKFLOW_VERSION = "1.0.0"

UID_KW_CLIPBOARD = "1A6D8A01-9F31-4C2B-8D11-UPIC00000001"
UID_ACT_CLIPBOARD = "1A6D8A01-9F31-4C2B-8D11-UPIC00000002"
UID_KW_SCREENSHOT = "1A6D8A01-9F31-4C2B-8D11-UPIC00000003"
UID_ACT_SCREENSHOT = "1A6D8A01-9F31-4C2B-8D11-UPIC00000004"
UID_KW_REMOTE = "1A6D8A01-9F31-4C2B-8D11-UPIC00000005"
UID_ACT_REMOTE = "1A6D8A01-9F31-4C2B-8D11-UPIC00000006"
UID_FILE_ACTION = "1A6D8A01-9F31-4C2B-8D11-UPIC00000007"
UID_ACT_FILES = "1A6D8A01-9F31-4C2B-8D11-UPIC00000008"
UID_NOTIFY_FILES = "1A6D8A01-9F31-4C2B-8D11-UPIC00000009"

FILES_UPLOAD_SCRIPT = r'''#!/bin/bash
set -euo pipefail
SCRIPT_PATH="${UPIC_SCRIPT_PATH:-/Applications/uPic.app/Contents/Resources/upic-upload.sh}"
if [[ ! -f "$SCRIPT_PATH" ]]; then
  printf 'uPic upload helper not found at %s\n' "$SCRIPT_PATH" >&2
  exit 1
fi
ARGS=()
if [[ -n "${UPIC_SHORTCUT_NAME:-}" ]]; then
  ARGS+=(-s "$UPIC_SHORTCUT_NAME")
fi
URLS="$(/bin/bash "$SCRIPT_PATH" "${ARGS[@]}" -- "$@")"
printf '%s' "$URLS" | pbcopy
printf '%s' "$URLS"
'''

REMOTE_UPLOAD_SCRIPT = r'''#!/bin/bash
set -euo pipefail
SCRIPT_PATH="${UPIC_SCRIPT_PATH:-/Applications/uPic.app/Contents/Resources/upic-upload.sh}"
if [[ ! -f "$SCRIPT_PATH" ]]; then
  printf 'uPic upload helper not found at %s\n' "$SCRIPT_PATH" >&2
  exit 1
fi
/bin/bash "$SCRIPT_PATH" --remote-url "$1"
'''


def build_info_plist() -> dict:
    return {
        "bundleid": "com.svend.uPic.alfred",
        "category": "Productivity",
        "createdby": "Svend (gee1k)",
        "description": "Upload clipboard images, screenshots, remote URLs, or selected files through uPic.",
        "disabled": False,
        "name": "uPic",
        "readme": (
            "Official Alfred workflow for uPic 2.0 on macOS (supports Alfred 5 & 6).\n\n"
            "Usage:\n"
            "- Upload clipboard content via the `upicc` keyword.\n"
            "- Capture a screenshot and upload via the `upics` keyword.\n"
            "- Re-host a public HTTP/HTTPS URL via the `upicu` keyword.\n"
            "- Upload selected files via the Universal Action 'Upload with uPic'.\n\n"
            "All keywords are configurable in Configure Workflow. For local file uploads, add the bundled Shortcut in uPic -> Settings -> Integrations."
        ),
        "version": WORKFLOW_VERSION,
        "webaddress": "https://upic.svend.cc",
        "userconfigurationconfig": [
            {
                "config": {
                    "default": "upicc",
                    "placeholder": "upicc",
                    "required": True,
                    "trim": True,
                },
                "description": "Keyword to upload current clipboard content with uPic.",
                "label": "Clipboard Upload Keyword",
                "type": "textfield",
                "variable": "UPIC_KW_CLIPBOARD",
            },
            {
                "config": {
                    "default": "upics",
                    "placeholder": "upics",
                    "required": True,
                    "trim": True,
                },
                "description": "Keyword to trigger uPic screenshot capture and upload.",
                "label": "Screenshot Upload Keyword",
                "type": "textfield",
                "variable": "UPIC_KW_SCREENSHOT",
            },
            {
                "config": {
                    "default": "upicu",
                    "placeholder": "upicu",
                    "required": True,
                    "trim": True,
                },
                "description": "Keyword to re-host a public http(s) URL with uPic.",
                "label": "Re-host URL Keyword",
                "type": "textfield",
                "variable": "UPIC_KW_REMOTE",
            },
            {
                "config": {
                    "default": "",
                    "placeholder": "Auto-detect (Upload with uPic / 通过 uPic 上传)",
                    "required": False,
                    "trim": True,
                },
                "description": "Optional Apple Shortcut name to target a specific uPic destination.",
                "label": "Shortcut Name",
                "type": "textfield",
                "variable": "UPIC_SHORTCUT_NAME",
            },
            {
                "config": {
                    "default": "/Applications/uPic.app/Contents/Resources/upic-upload.sh",
                    "placeholder": "/Applications/uPic.app/Contents/Resources/upic-upload.sh",
                    "required": False,
                    "trim": True,
                },
                "description": "Path to uPic's bundled upload helper script.",
                "label": "Upload Script Path",
                "type": "textfield",
                "variable": "UPIC_SCRIPT_PATH",
            },
        ],
        "connections": {
            UID_KW_CLIPBOARD: [
                {"destinationuid": UID_ACT_CLIPBOARD, "modifiers": 0, "modifiersubtext": "", "vitoclose": False}
            ],
            UID_KW_SCREENSHOT: [
                {"destinationuid": UID_ACT_SCREENSHOT, "modifiers": 0, "modifiersubtext": "", "vitoclose": False}
            ],
            UID_KW_REMOTE: [
                {"destinationuid": UID_ACT_REMOTE, "modifiers": 0, "modifiersubtext": "", "vitoclose": False}
            ],
            UID_FILE_ACTION: [
                {"destinationuid": UID_ACT_FILES, "modifiers": 0, "modifiersubtext": "", "vitoclose": False}
            ],
            UID_ACT_FILES: [
                {"destinationuid": UID_NOTIFY_FILES, "modifiers": 0, "modifiersubtext": "", "vitoclose": False}
            ],
        },
        "objects": [
            {
                "config": {
                    "argumenttype": 2,
                    "keyword": "{var:UPIC_KW_CLIPBOARD}",
                    "subtext": "Upload clipboard image, file, or URL through uPic",
                    "text": "uPic: Upload Clipboard",
                    "withspace": False,
                },
                "type": "alfred.workflow.input.keyword",
                "uid": UID_KW_CLIPBOARD,
                "version": 1,
            },
            {
                "config": {
                    "concurrently": False,
                    "escaping": 102,
                    "script": 'open -g "upic://upload-clipboard"',
                    "scriptargtype": 1,
                    "scriptfile": "",
                    "type": 0,
                },
                "type": "alfred.workflow.action.script",
                "uid": UID_ACT_CLIPBOARD,
                "version": 2,
            },
            {
                "config": {
                    "argumenttype": 2,
                    "keyword": "{var:UPIC_KW_SCREENSHOT}",
                    "subtext": "Start uPic screenshot capture and upload",
                    "text": "uPic: Screenshot & Upload",
                    "withspace": False,
                },
                "type": "alfred.workflow.input.keyword",
                "uid": UID_KW_SCREENSHOT,
                "version": 1,
            },
            {
                "config": {
                    "concurrently": False,
                    "escaping": 102,
                    "script": 'open -g "upic://screenshot"',
                    "scriptargtype": 1,
                    "scriptfile": "",
                    "type": 0,
                },
                "type": "alfred.workflow.action.script",
                "uid": UID_ACT_SCREENSHOT,
                "version": 2,
            },
            {
                "config": {
                    "argumenttype": 0,
                    "keyword": "{var:UPIC_KW_REMOTE}",
                    "subtext": "Download and upload a public http(s) URL to uPic",
                    "text": "uPic: Re-host Remote URL",
                    "withspace": True,
                },
                "type": "alfred.workflow.input.keyword",
                "uid": UID_KW_REMOTE,
                "version": 1,
            },
            {
                "config": {
                    "concurrently": False,
                    "escaping": 102,
                    "script": REMOTE_UPLOAD_SCRIPT,
                    "scriptargtype": 1,
                    "scriptfile": "",
                    "type": 0,
                },
                "type": "alfred.workflow.action.script",
                "uid": UID_ACT_REMOTE,
                "version": 2,
            },
            {
                "config": {
                    "acceptsmulti": 1,
                    "filetypes": [],
                    "name": "Upload with uPic",
                },
                "type": "alfred.workflow.trigger.action",
                "uid": UID_FILE_ACTION,
                "version": 1,
            },
            {
                "config": {
                    "concurrently": False,
                    "escaping": 102,
                    "script": FILES_UPLOAD_SCRIPT,
                    "scriptargtype": 1,
                    "scriptfile": "",
                    "type": 0,
                },
                "type": "alfred.workflow.action.script",
                "uid": UID_ACT_FILES,
                "version": 2,
            },
            {
                "config": {
                    "lastpathcomponent": False,
                    "onlyshowifquerypopulated": True,
                    "removeextension": False,
                    "text": "{query}",
                    "title": "Uploaded with uPic (Copied)",
                },
                "type": "alfred.workflow.output.notification",
                "uid": UID_NOTIFY_FILES,
                "version": 1,
            },
        ],
        "uidata": {
            UID_KW_CLIPBOARD: {"xpos": 80, "ypos": 60},
            UID_ACT_CLIPBOARD: {"xpos": 320, "ypos": 60},
            UID_KW_SCREENSHOT: {"xpos": 80, "ypos": 190},
            UID_ACT_SCREENSHOT: {"xpos": 320, "ypos": 190},
            UID_KW_REMOTE: {"xpos": 80, "ypos": 320},
            UID_ACT_REMOTE: {"xpos": 320, "ypos": 320},
            UID_FILE_ACTION: {"xpos": 80, "ypos": 460},
            UID_ACT_FILES: {"xpos": 320, "ypos": 460},
            UID_NOTIFY_FILES: {"xpos": 560, "ypos": 460},
        },
    }


def main() -> None:
    plist_path = ROOT / "info.plist"
    icon_path = ROOT / "icon.png"
    out_path = ROOT / "uPic.alfredworkflow"

    plist_bytes = plistlib.dumps(build_info_plist(), fmt=plistlib.FMT_XML)
    plist_path.write_bytes(plist_bytes)

    if not icon_path.exists():
        raise FileNotFoundError(f"Missing workflow icon: {icon_path}")

    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("info.plist", plist_bytes)
        zf.write(icon_path, "icon.png")

    print(f"Built {out_path.name} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
