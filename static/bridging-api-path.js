(function () {
  function fix(url) {
    if (typeof url !== 'string') return url;
    return url.replace('/api/api/', '/api/');
  }
  var open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    arguments[1] = fix(url);
    return open.apply(this, arguments);
  };
  var fetchImpl = window.fetch;
  window.fetch = function (input, init) {
    if (typeof input === 'string') input = fix(input);
    return fetchImpl.call(this, input, init);
  };
})();
