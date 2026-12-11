/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** Destination Name - Optional uPic destination name used when upic CLI or Local Service is enabled (ignored when Apple Shortcut Override is set). */
  "destinationName"?: string,
  /** Apple Shortcut Override - Optional Apple Shortcut name. When set, uploads run through this Shortcut instead of upic CLI / Local Service and ignore Destination Name. Leave empty to use CLI / Local Service (with automatic Shortcut fallback when Local Service is off). */
  "shortcutName"?: string,
  /** Copied Link Format - Format copied to the clipboard when uploading files. */
  "copyFormat": "url" | "markdown",
  /** Custom Upload Script Path - Leave empty to use /Applications/uPic.app/Contents/Resources/upic-upload.sh. */
  "scriptPath"?: string
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `upload-selected-files` command */
  export type UploadSelectedFiles = ExtensionPreferences & {}
  /** Preferences accessible in the `upload-files` command */
  export type UploadFiles = ExtensionPreferences & {}
  /** Preferences accessible in the `upload-clipboard` command */
  export type UploadClipboard = ExtensionPreferences & {}
  /** Preferences accessible in the `screenshot-upload` command */
  export type ScreenshotUpload = ExtensionPreferences & {}
  /** Preferences accessible in the `rehost-url` command */
  export type RehostUrl = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `upload-selected-files` command */
  export type UploadSelectedFiles = {}
  /** Arguments passed to the `upload-files` command */
  export type UploadFiles = {}
  /** Arguments passed to the `upload-clipboard` command */
  export type UploadClipboard = {}
  /** Arguments passed to the `screenshot-upload` command */
  export type ScreenshotUpload = {}
  /** Arguments passed to the `rehost-url` command */
  export type RehostUrl = {}
}

