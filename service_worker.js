function setupContextMenu() {
  chrome.contextMenus.create({
    id: 'data-ext',
    title: 'DataExt',
    contexts: ['selection']
  });
}

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenu();
  chrome.sidePanel.setPanelBehavior({
    openPanelOnActionClick: true
  });
});

chrome.contextMenus.onClicked.addListener((data, tab) => {
  // Store the last word in chrome.storage.session.
  chrome.storage.session.set({
    lastWord: data.selectionText
  });

  // Make sure the side panel is open.
  chrome.sidePanel.open({
    tabId: tab.id
  });
});