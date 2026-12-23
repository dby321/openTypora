function openOpenTypora() {
  chrome.tabs.create({ url: chrome.runtime.getURL('app/index.html') });
}

chrome.action.onClicked.addListener(() => {
  openOpenTypora();
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'open-editor') openOpenTypora();
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'open-opentypora',
    title: '用 openTypora 打开 Markdown 编辑器',
    contexts: ['page', 'selection'],
  });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === 'open-opentypora') openOpenTypora();
});
