import 'server-only';

/**
 * /chat/embed.js (#99): the one script another site adds to its pages.
 *
 *   <script src="https://emruz.com/chat/embed.js" data-site="KEY" async></script>
 *
 * It adds one iframe (the chat on the host, /chat/embed?site=KEY) and resizes it when the chat
 * opens or closes. No inline styles or eval, so it runs under a strict CSP that allows the script
 * and frame-src of the host. A signed-in visitor can be passed with data-visitor="<token>" or
 * window.EmruzChat.setVisitor(token). data-bot="KEY" picks a bot on that page; otherwise the
 * site's routes pick it from the page path, which is sent again when a single-page site navigates.
 * See docs/chat-module.md.
 */
export const EMBED_SCRIPT = `(function () {
  var s = document.currentScript;
  if (!s || window.EmruzChat) return;
  var site = s.getAttribute('data-site') || '';
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(site)) return;
  var origin = new URL(s.src).origin;
  var visitor = s.getAttribute('data-visitor') || null;
  var bot = s.getAttribute('data-bot') || null;
  var path = location.pathname;
  var open = false;
  // The closed button's size, reported by the chat (#103): the frame fits it, within limits
  var btnW = 72, btnH = 64;
  var f = document.createElement('iframe');
  f.src = origin + '/chat/embed?site=' + encodeURIComponent(site);
  f.title = 'Questions';
  f.setAttribute('allow', '');
  f.setAttribute('referrerpolicy', 'strict-origin');
  var st = f.style;
  st.position = 'fixed';
  st.border = '0';
  st.zIndex = '2147483000';
  st.background = 'transparent';
  // Same as the chat page, so browsers keep the frame see-through
  st.colorScheme = 'light';
  function size() {
    var small = window.innerWidth < 640;
    if (open && small) {
      st.right = '0'; st.bottom = '0'; st.width = '100vw'; st.height = '100vh';
    } else if (open) {
      st.right = '16px'; st.bottom = '16px'; st.width = '384px'; st.height = Math.min(640, window.innerHeight - 32) + 'px';
    } else {
      st.right = '8px'; st.bottom = '8px'; st.width = btnW + 'px'; st.height = btnH + 'px';
    }
  }
  size();
  window.addEventListener('resize', size);
  function hello() {
    f.contentWindow && f.contentWindow.postMessage({ type: 'emruz-chat:hello', site: site, visitor: visitor, path: path, bot: bot }, origin);
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== origin || e.source !== f.contentWindow) return;
    var d = e.data || {};
    if (d.type === 'emruz-chat:ready') hello();
    if (d.type === 'emruz-chat:open') { open = !!d.open; size(); }
    if (d.type === 'emruz-chat:size' && typeof d.width === 'number' && typeof d.height === 'number') {
      btnW = Math.max(56, Math.min(320, Math.round(d.width) + 16));
      btnH = Math.max(56, Math.min(96, Math.round(d.height) + 16));
      size();
    }
  });
  // Single-page sites change the path without a page load: tell the chat when it moves
  function moved() {
    if (location.pathname === path) return;
    path = location.pathname;
    f.contentWindow && f.contentWindow.postMessage({ type: 'emruz-chat:page', path: path }, origin);
  }
  window.addEventListener('popstate', moved);
  setInterval(moved, 1000);
  window.EmruzChat = {
    setVisitor: function (token) { visitor = typeof token === 'string' ? token : null; hello(); },
  };
  (document.body || document.documentElement).appendChild(f);
})();
`;

export function GET() {
  return new Response(EMBED_SCRIPT, {
    headers: {
      'content-type': 'text/javascript; charset=utf-8',
      'cache-control': 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
      // Any site may load the script; the chat inside the iframe checks the page's origin
      'access-control-allow-origin': '*',
      'cross-origin-resource-policy': 'cross-origin',
    },
  });
}
