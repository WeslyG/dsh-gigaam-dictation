// A stored URL never contains credentials. Only the two download processes receive them.
export function proxyAddress(value) {
  if (!value) return '';
  const match = /^(https?|socks5h?):\/\/([^/?#@\s\\]+)\/?$/i.exec(value);
  const invalid = () => { throw Error('Введите адрес HTTP(S), SOCKS5 или SOCKS5H без логина, пароля и пути.'); };
  if (!match) invalid();
  const scheme = match[1].toLowerCase();
  let url;
  try { url = new URL(scheme + '://' + match[2]); } catch { invalid(); }
  if (!url.hostname || url.port === '0' || url.username || url.password || url.hostname.includes('%')) invalid();
  if (!scheme.startsWith('socks')) return url.origin;
  return scheme + '://' + url.hostname.toLowerCase() + ':' + (url.port || '1080');
}

export function checkLogin(proxy, user) {
  if (typeof user !== 'string' || /[\x00-\x1f\x7f:]/.test(user) ||
      Buffer.byteLength(user) > 255 || (user && !proxy)) {
    throw Error('Проверьте логин и адрес прокси.');
  }
}

// Retain a secret only for the exact endpoint and login that received it.
export function nextPassword(previous, next, current, input) {
  if (!next.proxy || !next.proxyUser) return '';
  if (input === undefined) {
    return previous.proxy === next.proxy && previous.proxyUser === next.proxyUser ? current : '';
  }
  if (typeof input !== 'string' || /[\x00-\x1f\x7f]/.test(input) ||
      Buffer.byteLength(input) > (next.proxy.startsWith('socks') ? 255 : 1024)) {
    throw Error('Проверьте пароль прокси.');
  }
  return input;
}

export function downloadProxy({ proxy, proxyUser }, password) {
  if (!proxyUser) return proxy;
  if (!password) throw Error('Введите пароль прокси в настройках диктовки и нажмите «Сохранить».');
  const address = new URL(proxy);
  address.username = encodeURIComponent(proxyUser);
  address.password = encodeURIComponent(password);
  return address.href;
}

export function proxyEnv(proxy) {
  return proxy ? { https_proxy: proxy, HTTPS_PROXY: proxy, http_proxy: proxy, HTTP_PROXY: proxy, NO_PROXY: '', no_proxy: '' } : {};
}
