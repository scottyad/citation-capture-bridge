import { App, PluginSettingTab, Setting } from 'obsidian';
import type CitationCapturePlugin from '../main';

export interface PluginSettings {
  inboxFolder: string;
  duplicateAction: 'update' | 'append_highlight' | 'create_copy';
  openAfterCapture: boolean;
  tagPrefix: string;
  /** Preferred loopback port for the browser bridge. */
  bridgePort: number;
}

export const DEFAULT_PLUGIN_SETTINGS: PluginSettings = {
  inboxFolder: 'Literature',
  duplicateAction: 'append_highlight',
  openAfterCapture: true,
  tagPrefix: 'literature-note',
  bridgePort: 27300
};

export class CitationSettingTab extends PluginSettingTab {
  plugin: CitationCapturePlugin;

  constructor(app: App, plugin: CitationCapturePlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName('Literature notes folder')
      .setDesc('Vault folder path where captured literature notes will be stored.')
      .addText(text => text
        .setPlaceholder('Literature')
        .setValue(this.plugin.settings.inboxFolder)
        .onChange(async (value) => {
          this.plugin.settings.inboxFolder = value.trim() || 'Literature';
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Duplicate resolution')
      .setDesc('Behavior when capturing a citation with an existing citekey or DOI.')
      .addDropdown(drop => drop
        .addOption('append_highlight', 'Append new quotes & highlights to existing note')
        .addOption('update', 'Overwrite entire note with latest metadata')
        .addOption('create_copy', 'Create separate note with timestamp suffix')
        .setValue(this.plugin.settings.duplicateAction)
        .onChange(async (value: any) => {
          this.plugin.settings.duplicateAction = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Open note after capture')
      .setDesc('Automatically open the captured literature note in a new tab.')
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.openAfterCapture)
        .onChange(async (value) => {
          this.plugin.settings.openAfterCapture = value;
          await this.plugin.saveSettings();
        }));

    // Loopback bridge: this is what lets the extension save a note without the
    // operating system showing an external-protocol confirmation dialog.
    const livePort = this.plugin.bridge?.port ?? 0;
    const statusText = livePort
      ? `Listening on 127.0.0.1:${livePort}. The extension connects automatically.`
      : 'Not running. Enable this plugin and reload Obsidian.';

    new Setting(containerEl).setName('Browser bridge').setHeading();

    const statusEl = containerEl.createEl('p', { text: statusText });
    statusEl.addClass('setting-item-description');
    if (!livePort) statusEl.addClass('mod-warning');

    new Setting(containerEl)
      .setName('Bridge port')
      .setDesc('Port the extension talks to. Change only if it conflicts with another app; the next free port is used automatically.')
      .addText(text => text
        .setPlaceholder('27300')
        .setValue(String(this.plugin.settings.bridgePort))
        .onChange(async (value) => {
          const parsed = parseInt(value, 10);
          if (!Number.isFinite(parsed) || parsed < 1024 || parsed > 65535) return;
          this.plugin.settings.bridgePort = parsed;
          await this.plugin.saveSettings();
          await this.plugin.restartBridge(parsed);
          this.display();
        }));
  }
}
