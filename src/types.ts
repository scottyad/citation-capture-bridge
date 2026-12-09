/**
 * Types shared with the browser extension.
 *
 * This plugin is published as a standalone repository, so it cannot import the
 * monorepo's `@obsidian-citation/shared` workspace package. Only the shapes the
 * plugin actually reads are declared here. They must stay structurally
 * compatible with the extension's payload, which sends `data` matching
 * `CitationData`.
 */

export interface CitationData {
  title: string;
  authors: string[];
  year?: number | string;
  doi?: string;
  pmid?: string;
  arxivId?: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  publisher?: string;
  url: string;
  pdfUrl?: string;
  abstract?: string;
  bibtex?: string;
  selectedText?: string;
  note?: string;
  citekey: string;
  capturedAt: string;
  tags?: string[];
  aiSummary?: string;
}

/** Body posted by the extension to `POST /capture` on the loopback bridge. */
export interface BridgePayload {
  action: 'capture' | 'append_highlight' | 'status_check';
  data: CitationData;
  settings?: {
    folderPath?: string;
    vaultName?: string;
    template?: string;
  };
}
