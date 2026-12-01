'use strict';

(function () {
  const byId = id => document.getElementById(id);
  const home = byId('merchantPortalHome');
  const login = byId('merchantPortalLogin');
  if (!home || !login) return;
  const status = byId('merchantPortalStatus');
  const form = byId('merchantPortalForm');
  const key = byId('merchantPortalKey');
  const signIn = byId('merchantPortalSignIn');
  const language = byId('merchantPortalLanguage');
  const logout = byId('merchantPortalLogout');
  const orderRoute = location.pathname.replace(/\/$/, '') === '/merchant/orders';
  const financeRoute = !orderRoute && new URLSearchParams(location.search).get('view') === 'finance';
  const localeKey = 'tsun88.merchant.locale';
  const local = (zh, en) => document.documentElement.lang === 'en' ? en : zh;
  let message = [];
  let busy = false;
  let signedIn = false;

  function report(zh, en) {
    message = [zh, en];
    status.textContent = local(...message) || '';
  }

  function setLocale(locale) {
    document.documentElement.lang = locale;
    document.title = local('8TSUN8 商家後台', '8TSUN8 merchant dashboard');
    try { localStorage.setItem(localeKey, locale); } catch {}
    for (const [id, zh, en] of [
      ['merchantPortalTitle', '商家登入', 'Merchant sign-in'],
      ['merchantPortalKeyLabel', '商家存取金鑰', 'Merchant access key'],
      ['merchantPortalSignIn', '登入', 'Sign in'],
      ['merchantPortalRetry', '重新載入', 'Reload page'],
      ['merchantPortalLogout', '登出', 'Sign out'],
      ['merchantPortalMenuTitle', '商家後台', 'Merchant dashboard'],
      ['merchantPortalNew', '建立免付款訂單', 'Create a no-payment order'],
      ['merchantPortalHistory', '訂單歷史', 'Order history'],
      ['merchantPortalSales', '銷售分析', 'Sales analytics'],
      ['merchantPortalFinance', '財務管理', 'Finance management']
    ]) byId(id).textContent = local(zh, en);
    language.textContent = local('English', '繁體中文');
    report(...message);
    window.dispatchEvent(new CustomEvent('tsun-language-change', {detail: {locale}}));
  }

  async function fetchJson(url, options) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, {...options, signal: controller.signal});
      if (response.ok) return await response.json();
      const data = await response.json().catch(() => ({}));
      throw Object.assign(new Error(data.error), {status: response.status, code: data.error});
    } finally {
      clearTimeout(timer);
    }
  }

  window.readMerchantJson = async url => {
    try {
      return await fetchJson(url);
    } catch (error) {
      const transient = !error.status || [408, 500, 502, 503, 504].includes(error.status);
      if (!transient) throw error;
      await new Promise(resolve => setTimeout(resolve, 500));
      return fetchJson(url);
    }
  };

  function request(body) {
    const url = '/api/order-email?merchantPreview=1';
    if (!body) return window.readMerchantJson(url);
    return fetchJson(url, {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)
    });
  }

  function open(result) {
    if (orderRoute) window.openMerchantOrderReview(result.preview !== false);
    signedIn = true;
    login.hidden = true;
    logout.hidden = false;
    byId('merchantPortalFinance').hidden = result.preview === false;
    if (orderRoute) home.hidden = true;
    else if (financeRoute && result.preview !== false) { home.hidden = true; window.openMerchantFinance(); }
    else byId('merchantPortalMenu').hidden = false;
  }

  try { setLocale(localStorage.getItem(localeKey) === 'en' ? 'en' : 'zh-Hant'); } catch {}
  language.addEventListener('click', () => setLocale(local('en', 'zh-Hant')));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || signedIn) return;
    busy = true;
    signIn.disabled = true;
    report('正在登入…', 'Signing in…');
    try {
      open(await request({action: 'login', key: key.value}));
    } catch (error) {
      if (error.status === 401) report('商家金鑰不正確。', 'Incorrect merchant access key.');
      else report('暫時無法登入，請重試。', 'Could not sign in. Please try again.');
    } finally {
      busy = false;
      signIn.disabled = false;
      key.value = '';
    }
  });
  logout.addEventListener('click', async () => {
    logout.disabled = true;
    try {
      await request({action: 'logout'});
      location.replace('/merchant');
    } catch {
      logout.disabled = false;
      logout.textContent = local('重試登出', 'Retry sign-out');
    }
  });

  signIn.disabled = false;
  report('正在確認登入狀態…', 'Checking sign-in status…');
  request().then(result => {
    if (busy || signedIn) return;
    if (result.authenticated) open(result);
    else report('', '');
  }).catch(error => {
    if (busy || signedIn) return;
    if (error.status === 404) {
      signIn.disabled = true;
      report('商家後台目前未開放。', 'Merchant access is currently unavailable.');
    } else {
      report('暫時無法確認登入狀態。你可以直接登入或重新載入。', 'Could not check your session. Sign in or reload the page.');
    }
  });
})();
