(function () {
  'use strict';

  const API_PATTERNS = [
    '/api/search/',
    '/api/post/',
    '/api/recommend/',
    '/aweme/v1/',
    '/api/item_list/',
    '/api/tag/',
  ];

  function isTracked(url) {
    return API_PATTERNS.some(p => url.includes(p));
  }

  function dispatch(url, data) {
    window.postMessage({ __ttCrawler: true, url, data }, '*');
  }

  // --- fetch wrapper ---
  const _fetch = window.fetch;
  window.fetch = function (...args) {
    const url =
      typeof args[0] === 'string'
        ? args[0]
        : args[0] instanceof Request
        ? args[0].url
        : '';
    const promise = _fetch.apply(this, args);
    if (isTracked(url)) {
      promise
        .then(response => {
          const clone = response.clone();
          clone
            .json()
            .then(data => dispatch(url, data))
            .catch(() => {});
        })
        .catch(() => {});
    }
    return promise;
  };

  // --- XHR wrapper ---
  const _open = XMLHttpRequest.prototype.open;
  const _send = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__ttCrawlerUrl = url;
    return _open.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    if (this.__ttCrawlerUrl && isTracked(this.__ttCrawlerUrl)) {
      const url = this.__ttCrawlerUrl;
      this.addEventListener('load', function () {
        try {
          const data = JSON.parse(this.responseText);
          dispatch(url, data);
        } catch (_) {}
      });
    }
    return _send.apply(this, args);
  };
})();
