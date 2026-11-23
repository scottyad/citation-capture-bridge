import { Plugin, Notice } from 'obsidian';
import { CitationData, BridgePayload } from './src/types';
import { PluginSettings, DEFAULT_PLUGIN_SETTINGS, CitationSettingTab } from './src/settings';
import { VaultWriter } from './src/vault-writer';
import { BridgeServer } from './src/bridge-server';

export default class CitationCapturePlugin extends Plugin {
  // `declare` keeps the type without re-declaring a field the Obsidian base
  // class already defines; the others are assigned in onload().
  declare settings: PluginSettings;
  vaultWriter!: VaultWriter;
  bridge!: BridgeServer;

  async onload() {
    await this.loadSettings();
    this.vaultWriter = new VaultWriter(this.app, this.settings);

    // Start the loopback bridge so the extension can capture without triggering
    // the operating system's external-protocol dialog.
    this.bridge = new BridgeServer({
      port: this.settings.bridgePort,
      getVaultName: () => this.app.vault.getName(),
      onCapture: (data, folderPath) => this.handleIncomingCitation(data, folderPath)
    });

    const port = await this.bridge.start();
    if (port) {
      console.log(`Citation Capture: browser bridge listening on 127.0.0.1:${port}`);
      this.register(() => this.bridge.stop());
    } else {
      console.warn('Citation Capture: could not bind the browser bridge; the extension will fall back to obsidian:// URIs.');
      new Notice('Citation Capture: browser bridge could not start. The extension will fall back to obsidian:// links.');
    }

    // Register Obsidian Protocol Handler: obsidian://citation?action=capture&data=...
    this.registerObsidianProtocolHandler('citation', async (params) => {
      try {
        if (!params.data) {
          new Notice('Citation Capture: Received empty protocol payload.');
          return;
        }

        const payloadStr = decodeURIComponent(params.data);
        const payload: BridgePayload = JSON.parse(payloadStr);

        if (payload.action === 'capture' && payload.data) {
          await this.handleIncomingCitation(payload.data, payload.settings?.folderPath);
        } else {
          new Notice(`Citation Capture: Unsupported action "${payload.action}".`);
        }
      } catch (err: any) {
        console.error('Failed to handle incoming citation protocol URI:', err);
        new Notice(`Citation Capture Error: ${err.message}`);
      }
    });

    // Add ribbon icon to open literature folder
    this.addRibbonIcon('book-open', 'Citation Capture: Open Literature', () => {
      new Notice(`Literature notes are stored in: ${this.settings.inboxFolder}`);
    });

    // Add settings tab
    this.addSettingTab(new CitationSettingTab(this.app, this));
  }

  /**
   * Saves the note and (optionally) opens it. Returns the file that landed so
   * the loopback bridge can confirm the write to the extension; errors are
   * rethrown so the bridge answers with a failure instead of a false success.
   */
  async handleIncomingCitation(data: CitationData, customFolder?: string) {
    const file = await this.vaultWriter.saveCitation(data, customFolder);
    new Notice(`Captured: ${file.basename}`);

    let opened = false;
    if (this.settings.openAfterCapture) {
      const leaf = this.app.workspace.getLeaf(true);
      if (leaf) {
        await leaf.openFile(file);
        opened = true;
      }
    }

    return { file: file.path, opened };
  }

  /** Rebind the bridge after a port change, without reloading Obsidian. */
  async restartBridge(port: number): Promise<void> {
    if (!this.bridge) return;
    this.bridge.stop();
    this.bridge.setPreferredPort(port);
    const bound = await this.bridge.start();
    if (bound) {
      new Notice(`Citation Capture: bridge listening on 127.0.0.1:${bound}.`);
    } else {
      new Notice('Citation Capture: bridge could not start on the requested port.');
    }
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_PLUGIN_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
    this.vaultWriter = new VaultWriter(this.app, this.settings);
  }
}
