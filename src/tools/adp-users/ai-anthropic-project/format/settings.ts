/* The keys of the Claude Project Viewer's settings, which its page and its service both name (etalii.adp spec 119,
   data-model.md). The settings themselves, as the panel shows them, are client/tool-settings.ts. */
export const SETTING = {
  source: 'source',
  claudeFolder: 'claudeFolder',
  claudeCommand: 'claudeCommand',
  complianceKey: 'complianceKey',
  organization: 'organization',
  checkEvery: 'checkEvery',
  apiKey: 'apiKey',
  showArchived: 'showArchived',
  usageToken: 'usageToken',
} as const;
