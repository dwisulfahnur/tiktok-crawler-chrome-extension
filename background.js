'use strict';

let popupPort = null;

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'popup') return;
  popupPort = port;
  port.onDisconnect.addListener(() => {
    popupPort = null;
  });
});

chrome.runtime.onMessage.addListener((message, _sender, _sendResponse) => {
  if (message.type === 'CRAWL_PROGRESS' && popupPort) {
    try {
      popupPort.postMessage(message);
    } catch (_) {
      popupPort = null;
    }
  }
  return false;
});
