'use strict';

const CACHE_PREFIX = 'avaye-mosabeghat-pwa-';
const CACHE_VERSION = 'v2';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;

// فایل‌های ضروری برای اجرای مستقل برنامه؛ نام فایل‌هایی که واقعاً وجود دارند.
const CORE_FILES = [
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './favicon-48.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    // HTML هسته‌ای است: اگر قابل ذخیره نباشد، نصب آفلاین کامل نیست.
    await cache.add('./index.html');

    // نبودن یک آیکن یا manifest نباید کل نصب Service Worker را خراب کند.
    await Promise.allSettled(
      CORE_FILES.filter(file => file !== './index.html').map(file => cache.add(file))
    );
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    // برنامه‌ی نصب‌شده باید اول از نسخه‌ی محلی اجرا شود؛ شبکه فقط برای به‌روزرسانی.
    if (req.mode === 'navigate') {
      const cachedPage =
        await cache.match(req, { ignoreSearch: true }) ||
        await cache.match('./index.html');

      if (cachedPage) {
        // به‌روزرسانی غیرمسدودکننده؛ قطع اینترنت اجرای نسخه‌ی ذخیره‌شده را مختل نمی‌کند.
        fetch(req, { cache: 'no-cache' }).then(response => {
          if (response && response.ok) cache.put('./index.html', response.clone());
        }).catch(() => {});
        return cachedPage;
      }

      try {
        const response = await fetch(req);
        if (response && response.ok) await cache.put('./index.html', response.clone());
        return response;
      } catch (error) {
        return Response.error();
      }
    }

    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;

    try {
      const response = await fetch(req);
      if (response && response.ok) {
        await cache.put(req, response.clone()).catch(() => {});
      }
      return response;
    } catch (error) {
      return Response.error();
    }
  })());
});
