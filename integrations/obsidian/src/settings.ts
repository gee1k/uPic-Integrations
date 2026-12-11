import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import { isChineseLocale, t } from "./i18n";
import type UPicPlugin from "./main";
import {
  DEFAULT_SCRIPT_PATH,
  detectUPicEnvironment,
  openBundledShortcut,
  runTestUpload,
  type UPicEnvironmentStatus,
} from "./uploader";

export interface UPicPluginSettings {
  uploadOnPaste: boolean;
  uploadOnDrop: boolean;
  uploadNonImageFiles: boolean;
  deleteLocalAfterUpload: boolean;
  useFilenameAsAlt: boolean;
  destinationName: string;
  shortcutName: string;
  ignoredDomains: string;
  scriptPath: string;
}

export const DEFAULT_SETTINGS: UPicPluginSettings = {
  uploadOnPaste: true,
  uploadOnDrop: true,
  uploadNonImageFiles: false,
  deleteLocalAfterUpload: false,
  useFilenameAsAlt: false,
  destinationName: "",
  shortcutName: "",
  ignoredDomains: "",
  scriptPath: "",
};

export class UPicSettingTab extends PluginSettingTab {
  plugin: UPicPlugin;
  private envCheckSeq = 0;

  constructor(app: App, plugin: UPicPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    const strings = t();
    containerEl.empty();

    // Environment Status section (top section without redundant plugin-name h2)
    const statusBox = containerEl.createDiv({ cls: "upic-env-box" });
    this.renderEnvironmentStatus(statusBox);

    const actionsSetting = new Setting(containerEl)
      .setName(strings.envActionsTitle)
      .setDesc(strings.envActionsDesc);
    actionsSetting
      .addButton((btn) =>
        btn
          .setButtonText(strings.btnAddShortcut)
          .setCta()
          .onClick(async () => {
            const opened = await openBundledShortcut(isChineseLocale());
            if (opened) {
              new Notice(strings.noticeShortcutOpened);
            } else {
              new Notice(strings.noticeShortcutNotFound);
            }
          })
      )
      .addButton((btn) =>
        btn.setButtonText(strings.btnRecheck).onClick(() => {
          this.renderEnvironmentStatus(statusBox);
        })
      )
      .addButton((btn) =>
        btn.setButtonText(strings.btnTestUpload).onClick(async () => {
          btn.setDisabled(true);
          btn.setButtonText(strings.btnTesting);
          try {
            const url = await runTestUpload({
              scriptPath: this.plugin.settings.scriptPath,
              shortcutName: this.plugin.settings.shortcutName,
              destinationName: this.plugin.settings.destinationName,
            });
            new Notice(strings.noticeTestSuccess(url), 6000);
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(strings.noticeTestFailed(message), 8000);
          } finally {
            btn.setDisabled(false);
            btn.setButtonText(strings.btnTestUpload);
          }
        })
      );

    // Upload Behavior section
    new Setting(containerEl).setName(strings.behaviorHeading).setHeading();

    new Setting(containerEl)
      .setName(strings.settingUploadOnPaste)
      .setDesc(strings.settingUploadOnPasteDesc)
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.uploadOnPaste).onChange(async (value) => {
          this.plugin.settings.uploadOnPaste = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName(strings.settingUploadOnDrop)
      .setDesc(strings.settingUploadOnDropDesc)
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.uploadOnDrop).onChange(async (value) => {
          this.plugin.settings.uploadOnDrop = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName(strings.settingUploadNonImageFiles)
      .setDesc(strings.settingUploadNonImageFilesDesc)
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.uploadNonImageFiles).onChange(async (value) => {
          this.plugin.settings.uploadNonImageFiles = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName(strings.settingDeleteLocal)
      .setDesc(strings.settingDeleteLocalDesc)
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.deleteLocalAfterUpload).onChange(async (value) => {
          this.plugin.settings.deleteLocalAfterUpload = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName(strings.settingUseFilenameAsAlt)
      .setDesc(strings.settingUseFilenameAsAltDesc)
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.useFilenameAsAlt).onChange(async (value) => {
          this.plugin.settings.useFilenameAsAlt = value;
          await this.plugin.saveSettings();
        })
      );

    // Advanced & Vault Overrides section
    new Setting(containerEl).setName(strings.advancedHeading).setHeading();

    new Setting(containerEl)
      .setName(strings.settingDestinationName)
      .setDesc(strings.settingDestinationNameDesc)
      .addText((text) =>
        text
          .setPlaceholder(strings.settingDestinationNamePlaceholder)
          .setValue(this.plugin.settings.destinationName)
          .onChange(async (value) => {
            this.plugin.settings.destinationName = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(strings.settingShortcutName)
      .setDesc(strings.settingShortcutNameDesc)
      .addText((text) =>
        text
          .setPlaceholder(strings.settingShortcutNamePlaceholder)
          .setValue(this.plugin.settings.shortcutName)
          .onChange(async (value) => {
            this.plugin.settings.shortcutName = value.trim();
            await this.plugin.saveSettings();
            this.renderEnvironmentStatus(statusBox);
          })
      );

    new Setting(containerEl)
      .setName(strings.settingIgnoredDomains)
      .setDesc(strings.settingIgnoredDomainsDesc)
      .addTextArea((area) => {
        area
          .setPlaceholder(strings.settingIgnoredDomainsPlaceholder)
          .setValue(this.plugin.settings.ignoredDomains)
          .onChange(async (value) => {
            this.plugin.settings.ignoredDomains = value;
            await this.plugin.saveSettings();
          });
        area.inputEl.rows = 3;
        area.inputEl.cols = 32;
      });

    new Setting(containerEl)
      .setName(strings.settingScriptPath)
      .setDesc(strings.settingScriptPathDesc)
      .addText((text) => {
        text
          .setPlaceholder(strings.settingScriptPathPlaceholder || DEFAULT_SCRIPT_PATH)
          .setValue(this.plugin.settings.scriptPath)
          .onChange(async (value) => {
            this.plugin.settings.scriptPath = value.trim();
            await this.plugin.saveSettings();
            this.renderEnvironmentStatus(statusBox);
          });
        text.inputEl.addClass("upic-full-width");
      });
  }

  private renderEnvironmentStatus(container: HTMLElement): void {
    const strings = t();
    const seq = ++this.envCheckSeq;
    container.empty();
    void detectUPicEnvironment({
      scriptPath: this.plugin.settings.scriptPath,
      shortcutName: this.plugin.settings.shortcutName,
      isChinese: isChineseLocale(),
    }).then((status: UPicEnvironmentStatus) => {
      if (seq !== this.envCheckSeq) return;
      container.empty();
      if (!status.isMacOS) {
        this.appendStatusLine(container, false, strings.envMacOSOnly);
        return;
      }
      if (status.preferredTransport === "cli" && status.cliPath) {
        this.appendStatusLine(container, true, strings.envCLIReady(status.cliPath));
        this.appendStatusLine(container, true, strings.envShortcutOptional);
        return;
      }
      if (status.preferredTransport === "local-service") {
        this.appendStatusLine(container, true, strings.envLocalServiceReady);
        this.appendStatusLine(container, true, strings.envShortcutOptional);
        return;
      }
      this.appendStatusLine(
        container,
        status.scriptExists,
        status.scriptExists
          ? strings.envScriptReady(status.scriptPath)
          : strings.envScriptMissing(status.scriptPath)
      );
      this.appendStatusLine(
        container,
        status.shortcutExists,
        status.shortcutExists
          ? strings.envShortcutReady(status.installedShortcut || status.expectedShortcut)
          : strings.envShortcutMissing(status.expectedShortcut)
      );
    });
  }

  private appendStatusLine(container: HTMLElement, ok: boolean, message: string): void {
    const row = container.createDiv({ cls: "upic-env-row" });
    const badge = row.createSpan({
      cls: ok ? "upic-badge upic-badge-ok" : "upic-badge upic-badge-warn",
      text: ok ? "✓" : "!",
    });
    badge.setAttribute("aria-hidden", "true");
    row.createSpan({ cls: "upic-env-text", text: message });
  }
}
