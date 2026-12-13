// Prepare a regular link before the tap so Safari can use the user's gesture.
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
})();
