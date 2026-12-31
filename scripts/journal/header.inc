<script>
try {
  document.documentElement.dataset.theme = localStorage.getItem('journalTheme') ||
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
} catch {}
</script>
<link rel="stylesheet" href="/css/sidebar.css">
<link rel="stylesheet" href="/css/navbar.css">
<link rel="stylesheet" href="/css/journal.css">
<script defer src="/js/journal.js"></script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-VS2WHLJQNE"></script>
<script>
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments)}
gtag('js', new Date());
gtag('config', 'G-VS2WHLJQNE');
</script>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2818648950841660" crossorigin="anonymous"></script>
</head>
<body>
<header><a class="brand" href="/">ravzzy<span>.</span></a>
<button class="theme" hidden type="button" role="switch" aria-label="Dark mode" aria-checked="false">
  <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>
  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/></svg>
</button>
<a class="journal-rss" href="/blog/feed.xml" type="application/rss+xml" aria-label="Ravzzy Journal RSS feed" title="Subscribe via RSS">
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none">
    <circle cx="5" cy="19" r="2.2" fill="currentColor"/>
    <path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16" stroke="currentColor" stroke-width="2.7" stroke-linecap="round"/>
  </svg>
</a>
<div id="navbar-container" class="navbar-container">{{navbar}}</div>
<button type="button" class="menu-btn" aria-expanded="false" aria-controls="sidebar-container" aria-label="Toggle navigation">☰</button>
<div id="sidebar-container" class="sidebar-container" inert>{{sidebar}}</div>
</header>
