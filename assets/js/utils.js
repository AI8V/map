// ============================================
// DataMap Pro - Utility Functions (English Version)
// ============================================

// ============================================
// Number & Text Formatting
// ============================================

function formatNumber(num) {
    return new Intl.NumberFormat('en-US').format(num || 0);
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
}

function escapeJs(text) {
    if (!text) return '';
    return String(text).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"');
}

function truncate(text, length) {
    if (!text) return '';
    text = String(text);
    return text.length > length ? text.substring(0, length) + '...' : text;
}

function formatDate(date) {
    if (!date) return '-';
    try {
        return new Date(date).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    } catch {
        return String(date);
    }
}

function formatDateTime(date) {
    if (!date) return '-';
    try {
        return new Date(date).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return String(date);
    }
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Clean phone number - remove spaces, keep + and digits only
 */
function cleanPhone(phone) {
    if (!phone) return '';
    let cleaned = String(phone).trim();
    if (cleaned.startsWith('+')) {
        cleaned = '+' + cleaned.slice(1).replace(/[^\d]/g, '');
    } else {
        cleaned = cleaned.replace(/[^\d]/g, '');
    }
    return cleaned;
}

// ============================================
// Security: URL Sanitization
// ============================================

/**
 * Allowed URL protocols - blocks javascript:, data:, vbscript: etc.
 */
const SAFE_URL_PROTOCOLS = ['http:', 'https:', 'tel:', 'mailto:'];

/**
 * Sanitize a URL to prevent javascript: and other dangerous protocols.
 * Returns empty string if the URL is dangerous.
 *
 * @param {string} url - The URL to sanitize
 * @returns {string} - Safe URL or empty string
 */
function sanitizeUrl(url) {
    if (!url) return '';

    const str = String(url).trim();
    if (str === '') return '';

    // Allow relative URLs (paths starting with / or . or #)
    if (str.startsWith('/') || str.startsWith('./') || str.startsWith('../') || str.startsWith('#')) {
        return escapeHtml(str);
    }

    try {
        const parsed = new URL(str);
        if (SAFE_URL_PROTOCOLS.includes(parsed.protocol)) {
            return escapeHtml(str);
        }
    } catch {
        // Not a valid absolute URL — could be a plain string like "example.com"
        // Prefix with https:// if it looks like a domain
        if (/^[a-zA-Z0-9][\w.-]*\.[a-zA-Z]{2,}/.test(str)) {
            return escapeHtml('https://' + str);
        }
    }

    // Blocked — dangerous protocol or unrecognized
    return '';
}

/**
 * Sanitize a phone number for use in tel: href.
 * Only allows +, digits, *, #
 *
 * @param {string} phone - The phone number
 * @returns {string} - Safe tel: URI or empty string
 */
function sanitizeTel(phone) {
    if (!phone) return '';
    const cleaned = String(phone).replace(/[^\d+*#]/g, '');
    if (cleaned.length < 3) return '';
    return 'tel:' + cleaned;
}

/**
 * Sanitize an image URL. Only allows http/https.
 *
 * @param {string} url - The image URL
 * @returns {string} - Safe URL or empty string
 */
function sanitizeImageUrl(url) {
    if (!url) return '';
    const str = String(url).trim();
    if (str === '') return '';

    try {
        const parsed = new URL(str);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return escapeHtml(str);
        }
    } catch {
        // Not valid URL
    }

    return '';
}

// ============================================
// Security: Safe HTML Builder
// ============================================

/**
 * Build an insight text safely by separating data from markup.
 * Instead of embedding <strong> inside a string with escapeHtml,
 * this returns a pre-built safe HTML string.
 *
 * Usage:
 *   buildInsightText('Top city: {0} with {1} records', [cityName, count])
 *
 * Placeholders {0}, {1}, etc. are replaced with <strong>escapedValue</strong>
 * The template text itself is escaped too.
 *
 * @param {string} template - Text template with {0}, {1} placeholders
 * @param {Array} values - Values to insert (will be escaped)
 * @returns {string} - Safe HTML string
 */
function buildInsightText(template, values) {
    // Split template by placeholders
    const parts = template.split(/(\{\d+\})/g);

    return parts.map(part => {
        const match = part.match(/^\{(\d+)\}$/);
        if (match) {
            const index = parseInt(match[1]);
            const value = values[index] !== undefined ? values[index] : '';
            return '<strong>' + escapeHtml(String(value)) + '</strong>';
        }
        // Escape the template text itself
        return escapeHtml(part);
    }).join('');
}

/**
 * Build a safe HTML attribute value.
 * Escapes for use inside quoted HTML attributes.
 *
 * @param {string} value - The attribute value
 * @returns {string} - Escaped value safe for attributes
 */
function escapeAttr(value) {
    if (!value) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Build a safe link element HTML string.
 *
 * @param {string} url - The URL (will be sanitized)
 * @param {string} text - The link text (will be escaped)
 * @param {Object} options - { className, target, icon, ariaLabel }
 * @returns {string} - Safe <a> HTML or plain text if URL is invalid
 */
function buildSafeLink(url, text, options = {}) {
    const safeUrl = sanitizeUrl(url);
    const safeText = escapeHtml(text || url || '');

    if (!safeUrl) {
        return safeText; // Return plain text if URL is unsafe
    }

    const cls = options.className ? ` class="${escapeAttr(options.className)}"` : '';
    const target = options.target ? ` target="${escapeAttr(options.target)}" rel="noopener noreferrer"` : '';
    const aria = options.ariaLabel ? ` aria-label="${escapeAttr(options.ariaLabel)}"` : '';
    const icon = options.icon ? `<i class="bi bi-${escapeAttr(options.icon)} me-1" aria-hidden="true"></i>` : '';

    return `<a href="${safeUrl}"${cls}${target}${aria}>${icon}${safeText}</a>`;
}

/**
 * Build a safe phone link.
 *
 * @param {string} phone - Phone number
 * @param {Object} options - { className, ariaLabel }
 * @returns {string} - Safe <a href="tel:..."> HTML or plain text
 */
function buildPhoneLink(phone, options = {}) {
    if (!phone) return '-';

    const safeTel = sanitizeTel(phone);
    const display = escapeHtml(phone);

    if (!safeTel) {
        return display;
    }

    const cls = options.className ? ` class="${escapeAttr(options.className)}"` : '';
    const aria = options.ariaLabel ? ` aria-label="${escapeAttr(options.ariaLabel)}"` : '';
    const icon = options.icon !== false ? '<i class="bi bi-telephone me-1" aria-hidden="true"></i>' : '';

    return `<a href="${safeTel}"${cls}${aria}>${icon}${display}</a>`;
}

/**
 * Build a safe image tag.
 *
 * @param {string} url - Image URL
 * @param {string} alt - Alt text
 * @param {Object} options - { className, loading }
 * @returns {string} - Safe <img> HTML or empty string
 */
function buildSafeImage(url, alt, options = {}) {
    const safeUrl = sanitizeImageUrl(url);
    if (!safeUrl) return '';

    const cls = options.className ? ` class="${escapeAttr(options.className)}"` : '';
    const loading = options.loading || 'lazy';
    const safeAlt = escapeAttr(alt || '');

    return `<img src="${safeUrl}"${cls} alt="${safeAlt}" loading="${loading}" onerror="this.parentElement.style.display='none'">`;
}

// ============================================
// Star Rating
// ============================================

function generateStars(rating) {
    const r = parseFloat(rating) || 0;
    const full = Math.floor(r);
    const half = r % 1 >= 0.5;
    const empty = 5 - full - (half ? 1 : 0);

    return '<i class="bi bi-star-fill"></i>'.repeat(full) +
        (half ? '<i class="bi bi-star-half"></i>' : '') +
        '<i class="bi bi-star"></i>'.repeat(Math.max(0, empty));
}

function getScoreClass(score) {
    const s = parseFloat(score) || 0;
    if (s >= 4) return 'positive';
    if (s >= 2.5) return 'neutral';
    return 'negative';
}

function getPercentageClass(percentage) {
    if (percentage >= 20) return 'percentage-high';
    if (percentage >= 10) return 'percentage-medium';
    return 'percentage-low';
}

// ============================================
// UI Helpers
// ============================================

function showLoading(show, message) {
    const overlay = document.getElementById('loadingOverlay');
    if (!overlay) return;

    if (show) {
        overlay.classList.remove('d-none');
        const textEl = overlay.querySelector('.loading-text');
        if (textEl && message) textEl.textContent = message;
    } else {
        overlay.classList.add('d-none');
    }
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const id = 'toast-' + Date.now();
    const icons = {
        success: 'check-circle-fill',
        danger: 'exclamation-triangle-fill',
        warning: 'exclamation-circle-fill',
        info: 'info-circle-fill'
    };

    const toast = document.createElement('div');
    toast.id = id;
    toast.className = 'toast show';
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'assertive');
    toast.setAttribute('aria-atomic', 'true');

    // Build toast using DOM API instead of innerHTML
    const header = document.createElement('div');
    header.className = `toast-header bg-${type} text-white`;

    const icon = document.createElement('i');
    icon.className = `bi bi-${icons[type] || icons.info} me-2`;
    icon.setAttribute('aria-hidden', 'true');

    const title = document.createElement('strong');
    title.className = 'me-auto';
    title.textContent = 'Notification';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-close btn-close-white';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.addEventListener('click', () => toast.remove());

    header.appendChild(icon);
    header.appendChild(title);
    header.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'toast-body';
    body.textContent = message; // textContent — safe, no HTML injection

    toast.appendChild(header);
    toast.appendChild(body);

    container.appendChild(toast);
    setTimeout(() => {
        const el = document.getElementById(id);
        if (el) el.remove();
    }, 5000);
}

function announce(message) {
    let announcer = document.getElementById('sr-announcer');
    if (!announcer) {
        announcer = document.createElement('div');
        announcer.id = 'sr-announcer';
        announcer.setAttribute('role', 'status');
        announcer.setAttribute('aria-live', 'polite');
        announcer.className = 'visually-hidden';
        document.body.appendChild(announcer);
    }
    announcer.textContent = message;
    setTimeout(() => { announcer.textContent = ''; }, 1000);
}

// ============================================
// Navigation Record Count
// ============================================

async function updateNavCount(count) {
    try {
        if (count === undefined) {
            count = await DB.count();
        }
        const el = document.getElementById('navTotalRecords');
        if (el) el.textContent = formatNumber(count);
    } catch (e) {
        console.error('Error updating nav count:', e);
    }
}

// Alias for backward compatibility
const updateNavRecordCount = updateNavCount;
