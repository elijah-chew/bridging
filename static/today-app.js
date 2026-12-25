(function () {
  function signedIn(session) {
    if (!session) return false;
    if (session.user && (session.user.id || session.user.email)) return true;
    if (session.session && session.session.userId) return true;
    return false;
  }

  function paint(session) {
    if (!signedIn(session)) return;
    if (document.getElementById('today-app-side')) return;
    var top = document.querySelector('.topbar');
    if (top) top.style.display = 'none';
    var footer = document.querySelector('[data-bridging-site-footer], footer');
    if (footer) footer.style.display = 'none';
    var style = document.createElement('style');
    style.setAttribute('data-bl', 'today-app');
    style.textContent = 'body.today-app{display:flex;min-height:100vh;background:#fafafa}#today-app-side{width:240px;flex:0 0 240px;padding:24px;border-right:1px solid rgba(0,0,0,.08);background:#fff;display:flex;flex-direction:column;gap:8px}#today-app-side a{display:block;padding:10px 14px;border-radius:12px;color:#6b6b6b;text-decoration:none;font:500 14px/20px Inter,sans-serif}#today-app-side a.is-active{background:rgba(59,130,246,.10);color:#2f62fd;font-weight:600}.today-app .wrap-narrow{flex:1;padding:32px 40px} @media (max-width:767px){#today-app-side{display:none}body.today-app{display:block}}';
    document.head.appendChild(style);
    document.body.classList.add('today-app');
    var side = document.createElement('nav');
    side.id = 'today-app-side';
    side.setAttribute('data-bl', 'side');
    side.setAttribute('aria-label', 'E-Math');
    side.innerHTML = '<a href="/dashboard">Dashboard</a><a href="/notes">Notes</a><a href="/topics">Topics</a><a href="/practice">Practice</a><a href="/diagnostic">Diagnostic</a><a href="/analytics">Analytics</a><a class="is-active" href="/today">Daily question</a><a href="/account">Account</a>';
    document.body.insertBefore(side, document.body.firstChild);
  }

  function loadSession() {
    if (window.bridgingGetSession) return window.bridgingGetSession();
    return fetch('/api/auth/get-session', { credentials: 'include' }).then(function (res) { return res.json(); });
  }

  function start(attempt) {
    loadSession()
      .then(paint)
      .catch(function () {
        if ((attempt || 0) < 4) {
          setTimeout(function () { start((attempt || 0) + 1); }, 250);
        }
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { start(0); });
  } else {
    start(0);
  }
})();
