// Prepare native links before the tap so Safari can use the user's gesture.
// Run before the checkout recovery script makes a copy for missing orders.
(() => {
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios) return;
  const chat = document.querySelector('#tsunPaymentHelp .ts-payment-help');
  if (!chat) return;
  chat.removeAttribute('target');
  if (!chat.dataset.appLink) return;
  chat.href = chat.dataset.appLink;

  // The customer can choose the web fallback if iOS can't open WhatsApp.
  // Never replace the checkout tab on a timer, including on return from the app.
  document.getElementById('checkout').addEventListener('click', event => {
    const link = event.target.closest('.ts-payment-help[data-app-link]');
    if (!link) return;
    const fallback = link.parentElement.querySelector('.ts-payment-web');
    if (fallback) fallback.hidden = false;
  });

  // Only the floating button on the home screen shares checkout's app link.
  const home = document.querySelector('#tsunEnterGate .ts-whatsapp-chat');
  if (!home) return;
  home.href = chat.dataset.appLink;

  // Offer the same bilingual alternative if the browser stays on the page.
  const web = document.querySelector('#tsunPaymentHelp .ts-payment-web')?.cloneNode(true);
  if (!web) return;
  web.className = 'ts-whatsapp-web';
  web.setAttribute('translate', 'no');
  home.after(web);
  document.addEventListener('click', event => {
    web.hidden = !home.contains(event.target);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) web.hidden = true;
  });
})();
