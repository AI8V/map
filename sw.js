// ============================================
// DataMap Pro - Service Worker (English Version)
// ============================================

const CACHE_NAME = 'datamap-pro-v1';

const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './import.html',
    './analytics.html',
    './export.html',
    './manifest.json',
    './assets/css/common.css',
    './assets/css/main.css',
    './assets/css/import.css',
    './assets/css/analytics.css',
    './assets/css/export.css',
    './assets/js/utils.js',
    './assets/js/db.js',
    './assets/js/cities.js',
    './assets/js/app.js',
    './assets/js/import.js',
    './assets/js/analytics.js',
    './assets/js/export.js',
    './assets/js/xlsx.full.min.js',
    './assets/js/chart.umd.min.js',
    './assets/bootstrap/css/bootstrap.min.css',
    './assets/bootstrap/js/bootstrap.min.js',
    './assets/img/fav16.png',
    './assets/img/fav16D.png',
    './assets/img/fav32.png',
    './assets/img/fav32D.png',
    './assets/img/fav180.png',
    './assets/img/icon-192.png',
    './assets/img/icon-512.png'
];

// ============================================
// Install - Cache all assets
// ============================================
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('[SW] Caching app assets');
                return cache.addAll(ASSETS_TO_CACHE);
            })
            .then(() => {
                // Activate immediately without waiting
                return self.skipWaiting();
            })
            .catch((error) => {
                console.error('[SW] Cache install failed:', error);
            })
    );
});

// ============================================
// Activate - Clean old caches
// ============================================
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames
                        .filter((name) => name !== CACHE_NAME)
                        .map((name) => {
                            console.log('[SW] Deleting old cache:', name);
                            return caches.delete(name);
                        })
                );
            })
            .then(() => {
                // Take control of all pages immediately
                return self.clients.claim();
            })
    );
});

// ============================================
// Fetch - Cache First, then Network
// ============================================
self.addEventListener('fetch', (event) => {
    const request = event.request;

    // Only handle GET requests
    if (request.method !== 'GET') return;

    // Skip external CDN requests (Bootstrap Icons font, Google Fonts)
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) {
        // For external resources: Network first, cache as fallback
        event.respondWith(
            fetch(request)
                .then((response) => {
                    // Clone and cache successful external responses
                    if (response && response.status === 200) {
                        const responseClone = response.clone();
                        caches.open(CACHE_NAME).then((cache) => {
                            cache.put(request, responseClone);
                        });
                    }
                    return response;
                })
                .catch(() => {
                    // Fallback to cache for external resources
                    return caches.match(request);
                })
        );
        return;
    }

    // For local resources: Cache first, network as fallback
    event.respondWith(
        caches.match(request)
            .then((cachedResponse) => {
                if (cachedResponse) {
                    // Return cached version
                    // Also fetch updated version in background
                    event.waitUntil(
                        fetch(request)
                            .then((networkResponse) => {
                                if (networkResponse && networkResponse.status === 200) {
                                    caches.open(CACHE_NAME).then((cache) => {
                                        cache.put(request, networkResponse);
                                    });
                                }
                            })
                            .catch(() => { /* Network unavailable, no problem */ })
                    );
                    return cachedResponse;
                }

                // Not in cache, try network
                return fetch(request)
                    .then((networkResponse) => {
                        if (networkResponse && networkResponse.status === 200) {
                            const responseClone = networkResponse.clone();
                            caches.open(CACHE_NAME).then((cache) => {
                                cache.put(request, responseClone);
                            });
                        }
                        return networkResponse;
                    })
                    .catch(() => {
                        // Both cache and network failed
                        // For navigation requests, return the cached index page
                        if (request.mode === 'navigate') {
                            return caches.match('./index.html');
                        }
                        return new Response('Offline', {
                            status: 503,
                            statusText: 'Service Unavailable'
                        });
                    });
            })
    );
});

// ============================================
// Message handler - For manual cache updates
// ============================================
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }

    if (event.data && event.data.type === 'CLEAR_CACHE') {
        caches.delete(CACHE_NAME).then(() => {
            console.log('[SW] Cache cleared');
        });
    }
});