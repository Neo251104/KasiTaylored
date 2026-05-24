/* =============================================================
   KasiTaylored Studio. shared.js
   Splash · Header · Bottom Nav · Profile Drawer
   Loaded at bottom of <body>. DOM is already ready
   ============================================================= */

/* ── current page ── */
var _PAGE = location.pathname.split('/').pop() || 'index.html';
if (_PAGE === '' || _PAGE === '/') _PAGE = 'index.html';

/* ── helpers ── */
function _getUser() {
  try { return JSON.parse(localStorage.getItem('kts_user')) || null; } catch(e) { return null; }
}

/* ============================================================
   1. SPLASH . index.html only, fades out after 2s with hard fallback
   ============================================================ */
function _initSplash() {
  /* Hide both #kts-splash and legacy #splash */
  function _hideSplashes() {
    ['kts-splash', 'splash'].forEach(function(id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.style.transition = 'opacity 0.5s ease';
      el.style.opacity    = '0';
      el.style.pointerEvents = 'none';
      setTimeout(function() { el.style.display = 'none'; }, 520);
    });
  }

  var el = document.getElementById('kts-splash') || document.getElementById('splash');
  if (!el) return; /* not a splash page */

  /* Hard failsafe: no matter what, hide after 3.5s */
  var _done = false;
  var _failsafe = setTimeout(function() {
    if (!_done) { _done = true; _hideSplashes(); }
  }, 3500);

  /* Normal path: hide after 2s */
  setTimeout(function() {
    if (!_done) {
      _done = true;
      clearTimeout(_failsafe);
      _hideSplashes();
    }
  }, 2000);
}

/* ============================================================
   2. HEADER. logo + search bar only (no icons)
   ============================================================ */
function _initHeader() {
  var header = document.querySelector('header');
  if (!header) return;

  header.innerHTML =
    '<a href="index.html" style="flex-shrink:0;display:flex;align-items:center;">' +
      '<img src="logo.jpeg" alt="KasiTaylored Studio" id="kts-logo">' +
    '</a>' +
    '<div id="kts-sw">' +
      '<span id="kts-si"></span>' +
      '<input id="kts-search" placeholder="Search products or brands…" autocomplete="off">' +
      '<div id="kts-sd"></div>' +
    '</div>';

  /* Search */
  var inp = document.getElementById('kts-search');
  var drop = document.getElementById('kts-sd');
  if (!inp) return;

  inp.addEventListener('input', function() {
    var q = this.value.trim().toLowerCase();
    if (q.length < 2) { drop.style.display = 'none'; return; }
    var results = [];
    /* Search from Supabase products if available */
    if (window._ktsProducts && window._ktsProducts.length) {
      window._ktsProducts.forEach(function(p) {
        if ((p.name||'').toLowerCase().includes(q) || (p.category||'').toLowerCase().includes(q))
          results.push({ name:p.name, sub:'R'+p.price+' · '+p.category, img:p.image_url||(p.images&&p.images[0])||'', href:'product.html?id='+p.id });
      });
    }
    if (!results.length) { drop.innerHTML = '<div style="padding:12px;text-align:center;font-size:13px;color:#606060;">No results for "'+q+'"</div>'; drop.style.display='block'; return; }
    drop.innerHTML = results.slice(0,7).map(function(r){
      return '<a class="kts-sr" href="'+r.href+'">'+(r.img?'<img src="'+r.img+'" class="kts-sr-img">':'<div class="kts-sr-img"></div>')+'<div><div class="kts-sr-name">'+r.name+'</div><div class="kts-sr-sub">'+r.sub+'</div></div></a>';
    }).join('');
    drop.style.display = 'block';
  });
  document.addEventListener('click', function(e){ if(!inp.contains(e.target)&&!drop.contains(e.target)) drop.style.display='none'; });
  inp.addEventListener('keydown', function(e){ if(e.key==='Enter'&&this.value.trim()) window.location.href='portfolio.html?search='+encodeURIComponent(this.value.trim()); });
}

/* ============================================================
   3. BOTTOM NAV. 5 tabs
   ============================================================ */
function _initBottomNav() {
  if (document.getElementById('kts-bnav')) return;
  var u = _getUser();

  function _active(pages) { return pages.includes(_PAGE) ? 'active' : ''; }

  var nav = document.createElement('nav');
  nav.id = 'kts-bnav';
  nav.innerHTML = [
    { href:'index.html',     icon:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5z"/><path d="M9 21V12h6v9"/></svg>',    label:'Home',    pages:['index.html',''] },
    { href:'portfolio.html', icon:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',    label:'Shop',    pages:['portfolio.html','brand.html','brands.html','product.html'] },
    { href:'cart.html',      icon:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',    label:'Cart',    pages:['cart.html','checkout.html'] },
    { href:'wishlist.html',  icon:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',label:'Wishlist',pages:['wishlist.html'] },
    { href:'#',              icon:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>', label: u&&u.name ? u.name.split(' ')[0] : 'Profile', pages:['profile.html','orders.html','messages.html','seller.html','analytics.html','earnings.html','manage-orders.html','discount-codes.html','seller-messages.html','notifications.html','faq.html','about.html','contact.html','services.html','brand-setup.html'] }
  ].map(function(item){
    return '<a href="'+item.href+'" class="kts-bn '+_active(item.pages)+'" data-label="'+item.label+'">'+'<span class="kts-bni">'+item.icon+'</span><span class="kts-bnl">'+item.label+'</span></a>';
  }).join('');
  document.body.appendChild(nav);

  nav.querySelector('[href="#"]').addEventListener('click', function(e){ e.preventDefault(); _openDrawer(); });
}

/* ============================================================
   4. PROFILE DRAWER
   ============================================================ */
function _openDrawer() {
  var existing = document.getElementById('kts-drawer');
  if (existing) { existing.classList.add('open'); return; }

  var u = _getUser();
  var role  = (u&&u.role)||'guest';
  var init  = u&&u.name ? u.name.split(' ').map(function(w){return w[0];}).join('').toUpperCase().slice(0,2) : '?';
  var rColor = {owner:'#b388ff',seller:'#ffd600',buyer:'#2979ff',guest:'#606060'}[role]||'#606060';
  var rLabel = {owner:'App Owner',seller:'Seller',buyer:'Buyer',guest:'Guest'}[role]||'Guest';

  function _sec(label, items) {
    return '<div class="kts-ds">'+'<div class="kts-dl">'+label+'</div>'+items.map(function(i){
      return '<a href="'+i.href+'" class="kts-di'+(i.d?' danger':'')+'"><span class="kts-di-ic">'+i.ic+'</span><span>'+i.lb+'</span></a>';
    }).join('')+'</div>';
  }

  var sellerSec = (role==='seller'||role==='owner') ? _sec('Seller',[
    {href:'seller.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',lb:'Dashboard'},
    {href:'manage-orders.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="m9 12 2 2 4-4"/></svg>',lb:'Manage Orders'},
    {href:'seller-messages.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',lb:'Messages'},
    {href:'earnings.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',lb:'Earnings'},
    {href:'discount-codes.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',lb:'Discount Codes'},
    {href:'brand-setup.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',lb:'My Brand'},
  ]) : '';
  var ownerSec = role==='owner' ? _sec('Owner',[{href:'analytics.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',lb:'Analytics'}]) : '';
  var authSec  = u
    ? '<div class="kts-ds"><button class="kts-di danger" id="kts-logout"><span class="kts-di-ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg></span><span>Log Out</span></button></div>'
    : _sec('Get Started',[{href:'login.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>',lb:'Login'},{href:'signup.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>',lb:'Sign Up'}]);

  var d = document.createElement('div');
  d.id = 'kts-drawer';
  d.innerHTML =
    '<div id="kts-dbg"></div>'+
    '<div id="kts-dp">'+
      '<div style="width:40px;height:4px;background:#2a2a2a;border-radius:2px;margin:14px auto 6px;"></div>'+
      '<div class="kts-du">'+
        '<div class="kts-dav">'+init+'</div>'+
        '<div>'+
          '<div style="font-size:15px;font-weight:700;color:#f0f0f0;">'+(u?u.name||'User':'Not logged in')+'</div>'+
          (u?'<div style="font-size:12px;color:#606060;">'+u.email+'</div>':'<div style="font-size:12px;color:#606060;">Log in to access your account</div>')+
          '<span style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:'+rColor+';">'+rLabel+'</span>'+
        '</div>'+
      '</div>'+
      _sec('Account',[
        {href:'profile.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',lb:'My Profile'},
        {href:'orders.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',lb:'My Orders'},
        {href:'messages.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',lb:'Messages'},
        {href:'notifications.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',lb:'Notifications'},
      ])+
      sellerSec + ownerSec +
      _sec('Explore',[
        {href:'brands.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',lb:'Brands'},
        {href:'faq.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',lb:'Help & FAQ'},
        {href:'about.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',lb:'About Us'},
        {href:'contact.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',lb:'Contact'},
        {href:'services.html',ic:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',lb:'Services'},
      ])+
      authSec+
    '</div>';
  document.body.appendChild(d);

  document.getElementById('kts-dbg').addEventListener('click', function(){ d.classList.remove('open'); });
  var lb = document.getElementById('kts-logout');
  if (lb) lb.addEventListener('click', async function(){
    try { if(typeof authLogout==='function') await authLogout(); } catch(e){}
    localStorage.removeItem('kts_user');
    window.location.href = 'index.html';
  });
  requestAnimationFrame(function(){ d.classList.add('open'); });
}

/* ============================================================
   INIT. called directly (DOM already ready at bottom of body)
   ============================================================ */
_initSplash();
_initHeader();
_initBottomNav();

/* Sync user from Supabase session on every page */
(async function() {
  try {
    if (typeof authGetUser === 'function') {
      var u = await authGetUser();
      if (u) localStorage.setItem('kts_user', JSON.stringify(u));
      else localStorage.removeItem('kts_user');
    }
  } catch(e) {}
})();
