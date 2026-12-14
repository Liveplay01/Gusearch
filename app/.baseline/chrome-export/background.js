// The page with the one button opens by itself after loading, and again from the toolbar icon.
const open = () => chrome.tabs.create({ url: 'send.html' })
chrome.runtime.onInstalled.addListener(open)
chrome.action.onClicked.addListener(open)
