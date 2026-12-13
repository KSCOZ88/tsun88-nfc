"""Shared shop contact details, independent of pet owners' phones."""

DISPLAY_NUMBER = "+852 9511 4233"
CHAT_NUMBER = "".join(c for c in DISPLAY_NUMBER if c.isdigit())
CHAT_URL = "https://wa.me/" + CHAT_NUMBER
CHAT_APP_URL = "whatsapp://send?phone=" + CHAT_NUMBER
PHONE_LINK = f'<a href="tel:+{CHAT_NUMBER}">{DISPLAY_NUMBER}</a>'
CONTACT_LINK = f'<a href="{CHAT_URL}" rel="noreferrer">{DISPLAY_NUMBER}</a>'
CHAT_STYLE = '<link rel="stylesheet" href="/assets/whatsapp-support.css">'

# Keep the link native so a mobile browser can hand it straight to WhatsApp.
# The language follows the storefront's existing <html lang> switch.
CHAT_ICON = """<svg viewBox="0 0 32 32" width="27" height="27" fill="currentColor" aria-hidden="true" focusable="false">
    <path fill-rule="evenodd" d="M16.1 2a13.9 13.9 0 0 0-12 20.88L2.1 30l7.32-1.92A13.9 13.9 0 1 0 16.1 2Zm0 2.36a11.53 11.53 0 1 1-5.86 21.46l-.42-.25-4.36 1.14 1.16-4.24-.27-.44A11.54 11.54 0 0 1 16.1 4.36Z"/>
    <path d="M12.3 9.65c-.25-.57-.49-.58-.73-.59h-.64c-.33 0-.66.13-.93.43-.31.32-1.21 1.18-1.21 2.88 0 1.71 1.24 3.35 1.41 3.58.18.24 2.45 3.74 5.94 5.25 2.91 1.26 3.51 1.01 4.15.94.63-.06 2.04-.83 2.33-1.63.29-.81.29-1.5.2-1.64s-.32-.23-.66-.4l-2.39-1.13c-.32-.12-.55-.17-.78.18s-.9 1.13-1.1 1.36-.41.26-.75.09a9.48 9.48 0 0 1-2.8-1.73 10.39 10.39 0 0 1-1.94-2.42c-.2-.35-.02-.53.15-.7.16-.16.35-.41.52-.61s.23-.35.35-.58c.11-.23.05-.43-.03-.61l-1.09-2.67Z"/>
  </svg>"""

CHAT_BUTTON = f"""<a class="ts-whatsapp-chat" href="{CHAT_URL}" rel="noreferrer" translate="no">
  {CHAT_ICON}
  <span class="wa-english" lang="en">WhatsApp<span class="wa-sr"> customer support</span></span>
  <span class="wa-chinese" lang="zh-Hant">WhatsApp 客服</span>
</a>"""

# Move both links together when the selected payment method changes.
PAYMENT_HELP = f"""<span id="tsunPaymentHelp" class="ts-payment-support" translate="no">
<a class="ts-payment-help" href="{CHAT_URL}" data-app-link="{CHAT_APP_URL}" target="_blank" rel="noopener noreferrer">
  <span class="wa-english" lang="en">Need help paying?</span>
  <span class="wa-chinese" lang="zh-Hant">付款遇到問題？</span>
  <span class="wa-contact">{CHAT_ICON}
    <span class="wa-english" lang="en">Chat on WhatsApp</span>
    <span class="wa-chinese" lang="zh-Hant">WhatsApp 客服</span>
  </span>
</a>
<a class="ts-payment-web" href="{CHAT_URL}" target="_blank" rel="noopener noreferrer" hidden>
  <span class="wa-english" lang="en">App didn’t open? Try the web link</span>
  <span class="wa-chinese" lang="zh-Hant">App 沒有開啟？改用網頁連結</span>
</a>
</span>"""
