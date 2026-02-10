// ============================================
// DataMap Pro - Main App (Data Management)
// English Version — LTR
// ============================================

// ============================================
// State
// ============================================
let currentPage = 1;
let totalFilteredCount = 0;
let hasAnyData = false;
const ITEMS_PER_PAGE = 25;

// Debounce timer for search
let _searchTimer = null;
const SEARCH_DEBOUNCE = 300;

// ============================================
// Initialization
// ============================================
document.addEventListener('DOMContentLoaded', async function () {
    await initDB();
    await loadData();
});

// ============================================
// Data Loading
// ============================================

async function loadData() {
    showLoading(true);

    try {
        const stats = await DB.getStats();
        const totalRecords = stats.totalRecords;

        await updateNavCount(totalRecords);

        // Check if database has any data at all
        if (totalRecords === 0) {
            hasAnyData = false;
            showPageEmptyState(true);
            showLoading(false);
            return;
        }

        // Database has data — show the main content
        hasAnyData = true;
        showPageEmptyState(false);

        await updateStatsFromData(stats);
        await populateFilters();
        await fetchAndRenderPage();

    } catch (error) {
        console.error('Load error:', error);
        showToast('Error loading data', 'danger');
    } finally {
        showLoading(false);
    }
}

/**
 * Toggle between page-level empty state and main content
 * @param {boolean} show - true = show empty state, false = show content
 */
function showPageEmptyState(show) {
    const emptyState = document.getElementById('pageEmptyState');
    const mainContent = document.getElementById('mainPageContent');

    if (show) {
        emptyState.classList.remove('d-none');
        mainContent.classList.add('d-none');
    } else {
        emptyState.classList.add('d-none');
        mainContent.classList.remove('d-none');
    }
}

function getCurrentFilters() {
    return {
        search: (document.getElementById('searchInput').value || '').trim() || undefined,
        city: document.getElementById('cityFilter').value || undefined,
        category: document.getElementById('categoryFilter').value || undefined,
        keyword: document.getElementById('keywordFilter').value || undefined
    };
}

function getCurrentSort() {
    return document.getElementById('sortBy').value || 'name';
}

async function fetchAndRenderPage() {
    const filters = getCurrentFilters();
    const sortBy = getCurrentSort();

    try {
        const result = await DB.getPage(filters, sortBy, currentPage, ITEMS_PER_PAGE);

        totalFilteredCount = result.totalFiltered;
        renderTable(result.records);
        renderPagination();

    } catch (error) {
        console.error('Fetch page error:', error);
        showToast('Error fetching data', 'danger');
    }
}

// ============================================
// Statistics
// ============================================

async function updateStats() {
    const stats = await DB.getStats();
    updateStatsFromData(stats);
}

/**
 * Separated to allow reuse from loadData without double-fetching stats
 */
function updateStatsFromData(stats) {
    document.getElementById('totalRecords').textContent = formatNumber(stats.totalRecords);
    document.getElementById('totalCities').textContent = formatNumber(stats.totalCities);
    document.getElementById('totalCategories').textContent = formatNumber(stats.totalCategories);
    document.getElementById('totalKeywords').textContent = formatNumber(stats.totalKeywords);
    document.getElementById('avgRating').textContent = stats.avgRating;
    document.getElementById('totalReviews').textContent = formatNumber(stats.totalReviews);
}

// ============================================
// Filters
// ============================================

async function populateFilters() {
    const stats = await DB.getStats();

    const citySelect = document.getElementById('cityFilter');
    const currentCity = citySelect.value;
    citySelect.innerHTML = '<option value="">All Cities</option>';
    stats.cities.forEach(city => {
        const opt = document.createElement('option');
        opt.value = city;
        opt.textContent = city;
        citySelect.appendChild(opt);
    });
    if (currentCity) citySelect.value = currentCity;

    const catSelect = document.getElementById('categoryFilter');
    const currentCat = catSelect.value;
    catSelect.innerHTML = '<option value="">All Categories</option>';
    stats.categories.forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        catSelect.appendChild(opt);
    });
    if (currentCat) catSelect.value = currentCat;

    const kwSelect = document.getElementById('keywordFilter');
    const currentKw = kwSelect.value;
    kwSelect.innerHTML = '<option value="">All Keywords</option>';
    stats.keywords.forEach(kw => {
        const opt = document.createElement('option');
        opt.value = kw;
        opt.textContent = kw;
        kwSelect.appendChild(opt);
    });
    if (currentKw) kwSelect.value = currentKw;
}

function handleSearch() {
    clearTimeout(_searchTimer);
    _searchTimer = setTimeout(() => {
        currentPage = 1;
        fetchAndRenderPage();
    }, SEARCH_DEBOUNCE);
}

function handleFilter() {
    currentPage = 1;
    fetchAndRenderPage();
}

function handleSort() {
    currentPage = 1;
    fetchAndRenderPage();
}

function resetFilters() {
    document.getElementById('searchInput').value = '';
    document.getElementById('cityFilter').value = '';
    document.getElementById('categoryFilter').value = '';
    document.getElementById('keywordFilter').value = '';
    document.getElementById('sortBy').value = 'name';

    currentPage = 1;
    fetchAndRenderPage();
    showToast('Filters reset', 'info');
}

// ============================================
// Table Rendering — XSS-safe with sanitized URLs
// ============================================

function renderTable(pageData) {
    const tbody = document.getElementById('tableBody');
    const emptyState = document.getElementById('emptyState');
    const countEl = document.getElementById('filteredCount');

    countEl.textContent = `${formatNumber(totalFilteredCount)} result(s)`;

    if (!pageData || pageData.length === 0) {
        tbody.innerHTML = '';
        emptyState.classList.remove('d-none');
        document.getElementById('paginationContainer').classList.add('d-none');
        return;
    }

    emptyState.classList.add('d-none');
    document.getElementById('paginationContainer').classList.remove('d-none');

    const start = (currentPage - 1) * ITEMS_PER_PAGE;

    tbody.innerHTML = pageData.map((record, index) => {
        const rowNum = start + index + 1;
        const name = escapeHtml(record.Name || '-');
        const city = escapeHtml(record.cityExtracted || '-');
        const phone = escapeHtml(record.Phone || '-');
        const category = escapeHtml(record.Category || '-');
        const rating = escapeHtml(record.Rating || '0');
        const reviews = formatNumber(record.Reviews || 0);
        const keyword = escapeHtml(record.keyword || '-');

        // Safe website display
        const websiteHtml = record.Website
            ? '<br><small class="text-muted"><i class="bi bi-globe me-1" aria-hidden="true"></i>' +
              escapeHtml(truncate(record.Website, 25)) + '</small>'
            : '';

        // Safe phone link
        const phoneHtml = record.Phone
            ? buildPhoneLink(record.Phone, {
                className: 'phone-link',
                ariaLabel: 'Call ' + phone
              })
            : '-';

        // Safe record ID for onclick — ensure it's a number
        const safeId = parseInt(record.id);
        if (isNaN(safeId)) return '';

        return `
            <tr>
                <td>
                    <input type="checkbox" class="form-check-input row-check" data-id="${safeId}"
                        aria-label="Select ${name}" onchange="updateDeleteButton()">
                </td>
                <td><span class="badge bg-secondary">${rowNum}</span></td>
                <td>
                    <span class="fw-bold">${name}</span>
                    ${websiteHtml}
                </td>
                <td>
                    <span class="d-flex align-items-center">
                        <i class="bi bi-geo-alt text-info me-1" aria-hidden="true"></i>
                        ${city}
                    </span>
                </td>
                <td>${phoneHtml}</td>
                <td><span class="badge-category">${category}</span></td>
                <td>
                    <span class="rating-badge" aria-label="Rating ${rating} out of 5">
                        <i class="bi bi-star-fill me-1" aria-hidden="true"></i>${rating}
                    </span>
                </td>
                <td>${reviews}</td>
                <td><span class="badge-keyword">${keyword}</span></td>
                <td>
                    <div class="d-flex gap-1" role="group" aria-label="Actions">
                        <button class="btn-action btn-view" onclick="viewRecord(${safeId})" aria-label="View ${name}">
                            <i class="bi bi-eye" aria-hidden="true"></i>
                        </button>
                        <button class="btn-action btn-edit" onclick="editRecord(${safeId})" aria-label="Edit ${name}">
                            <i class="bi bi-pencil" aria-hidden="true"></i>
                        </button>
                        <button class="btn-action btn-delete" onclick="deleteRecord(${safeId})" aria-label="Delete ${name}">
                            <i class="bi bi-trash3" aria-hidden="true"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

// ============================================
// Pagination
// ============================================

function renderPagination() {
    const totalPages = Math.ceil(totalFilteredCount / ITEMS_PER_PAGE);
    const pagination = document.getElementById('pagination');

    if (totalPages <= 1) {
        pagination.innerHTML = '';
        return;
    }

    let html = '';

    html += `
        <li class="page-item ${currentPage === 1 ? 'disabled' : ''}">
            <a class="page-link" href="#" onclick="goToPage(${currentPage - 1}); return false;"
               aria-label="Previous" ${currentPage === 1 ? 'tabindex="-1"' : ''}>
                <i class="bi bi-chevron-left" aria-hidden="true"></i>
            </a>
        </li>
    `;

    const startPage = Math.max(1, currentPage - 2);
    const endPage = Math.min(totalPages, currentPage + 2);

    if (startPage > 1) {
        html += `<li class="page-item"><a class="page-link" href="#" onclick="goToPage(1); return false;">1</a></li>`;
        if (startPage > 2) html += `<li class="page-item disabled"><span class="page-link">...</span></li>`;
    }

    for (let i = startPage; i <= endPage; i++) {
        html += `
            <li class="page-item ${i === currentPage ? 'active' : ''}">
                <a class="page-link" href="#" onclick="goToPage(${i}); return false;"
                   ${i === currentPage ? 'aria-current="page"' : ''}>${i}</a>
            </li>
        `;
    }

    if (endPage < totalPages) {
        if (endPage < totalPages - 1) html += `<li class="page-item disabled"><span class="page-link">...</span></li>`;
        html += `<li class="page-item"><a class="page-link" href="#" onclick="goToPage(${totalPages}); return false;">${totalPages}</a></li>`;
    }

    html += `
        <li class="page-item ${currentPage === totalPages ? 'disabled' : ''}">
            <a class="page-link" href="#" onclick="goToPage(${currentPage + 1}); return false;"
               aria-label="Next" ${currentPage === totalPages ? 'tabindex="-1"' : ''}>
                <i class="bi bi-chevron-right" aria-hidden="true"></i>
            </a>
        </li>
    `;

    pagination.innerHTML = html;
}

function goToPage(page) {
    const totalPages = Math.ceil(totalFilteredCount / ITEMS_PER_PAGE);
    if (page < 1 || page > totalPages) return;
    currentPage = page;
    fetchAndRenderPage();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ============================================
// Select All / Delete Selected
// ============================================

function toggleSelectAll() {
    const selectAll = document.getElementById('selectAll');
    document.querySelectorAll('.row-check').forEach(cb => {
        cb.checked = selectAll.checked;
    });
    updateDeleteButton();
}

function updateDeleteButton() {
    const checked = document.querySelectorAll('.row-check:checked');
    const btn = document.getElementById('btnDeleteSelected');
    if (checked.length > 0) {
        btn.classList.remove('d-none');
        btn.innerHTML = `<i class="bi bi-trash3 me-1" aria-hidden="true"></i> Delete Selected (${parseInt(checked.length)})`;
    } else {
        btn.classList.add('d-none');
    }
}

async function deleteSelected() {
    const checked = document.querySelectorAll('.row-check:checked');
    const ids = Array.from(checked).map(cb => parseInt(cb.dataset.id)).filter(id => !isNaN(id));

    if (ids.length === 0) return;

    if (!confirm(`Are you sure you want to delete ${ids.length} record(s)?`)) return;

    showLoading(true);
    try {
        await DB.deleteBulk(ids);
        showToast(`${ids.length} record(s) deleted`, 'success');
        await loadData();
    } catch (error) {
        showToast('Error during deletion', 'danger');
    } finally {
        showLoading(false);
    }
}

// ============================================
// View Record — XSS-safe with sanitized URLs
// ============================================

async function viewRecord(id) {
    const safeId = parseInt(id);
    if (isNaN(safeId)) return;

    const record = await DB.getById(safeId);
    if (!record) return;

    const body = document.getElementById('viewModalBody');
    const mapBtn = document.getElementById('btnOpenMap');

    // Set map link safely
    const listingUrl = sanitizeUrl(record['Listing URL']);
    if (listingUrl) {
        mapBtn.href = listingUrl;
        mapBtn.classList.remove('d-none');
    } else if (record.Lat && record.Long) {
        const lat = parseFloat(record.Lat);
        const lng = parseFloat(record.Long);
        if (!isNaN(lat) && !isNaN(lng)) {
            mapBtn.href = `https://www.google.com/maps?q=${lat},${lng}`;
            mapBtn.classList.remove('d-none');
        } else {
            mapBtn.classList.add('d-none');
        }
    } else {
        mapBtn.classList.add('d-none');
    }

    body.innerHTML = buildViewModalContent(record);

    new bootstrap.Modal(document.getElementById('viewModal')).show();
}

/**
 * Build the full view modal content with all XSS protections
 */
function buildViewModalContent(record) {
    const name = escapeHtml(record.Name || '-');

    // Safe links
    const phoneLink = buildPhoneLink(record.Phone, { className: 'phone-link' });

    const websiteLink = record.Website
        ? buildSafeLink(record.Website, truncate(record.Website, 40), {
            className: 'link-primary',
            target: '_blank'
          })
        : '-';

    const menuLink = record.Menu
        ? buildSafeLink(record.Menu, 'View', { target: '_blank' })
        : '';

    const bookLink = record['Book Online']
        ? buildSafeLink(record['Book Online'], 'Book', { target: '_blank' })
        : '';

    // Safe image
    const imageHtml = buildSafeImage(record['Image URL'], 'Image of ' + (record.Name || ''), {
        className: 'business-image'
    });

    const imageContainer = imageHtml
        ? `<div class="business-image-container">${imageHtml}</div>`
        : '';

    // Safe coordinates
    const coordsHtml = buildCoordsHtml(record);

    return `
        <div class="row">
            <div class="col-md-8">
                <h3 class="detail-title">
                    <i class="bi bi-building me-2" aria-hidden="true"></i>
                    ${name}
                </h3>

                ${buildBasicInfoSection(record)}
                ${buildContactSection(record, phoneLink, websiteLink, menuLink, bookLink)}
                ${buildBusinessInfoSection(record)}
                ${buildServicesSection(record)}
                ${buildReviewsSection(record)}
            </div>

            <div class="col-md-4">
                ${imageContainer}
                
                <div class="rating-box">
                    <div class="rating-stars" aria-hidden="true">${generateStars(record.Rating)}</div>
                    <p class="rating-value">${escapeHtml(record.Rating || '0')}</p>
                    <p class="rating-count">${formatNumber(record.Reviews || 0)} review(s)</p>
                </div>

                ${coordsHtml}
            </div>
        </div>
    `;
}

function buildBasicInfoSection(record) {
    let items = '';

    items += buildDetailItem('Address', escapeHtml(record.Address || '-'));

    if (record['Street Address']) {
        items += buildDetailItem('Street Address', escapeHtml(record['Street Address']));
    }

    items += buildDetailItem('City', escapeHtml(record.cityExtracted || '-'));

    if (record.State) {
        items += buildDetailItem('State/Region', escapeHtml(record.State));
    }

    if (record.ZipCode) {
        items += buildDetailItem('Zip Code', escapeHtml(record.ZipCode));
    }

    items += buildDetailItem('Category',
        `<span class="badge-category">${escapeHtml(record.Category || '-')}</span>`
    );

    items += buildDetailItem('Keyword',
        `<span class="badge-keyword">${escapeHtml(record.keyword || '-')}</span>`
    );

    return `
        <div class="detail-section">
            <h4 class="detail-section-title">Basic Information</h4>
            <div class="detail-grid">${items}</div>
        </div>
    `;
}

function buildContactSection(record, phoneLink, websiteLink, menuLink, bookLink) {
    let items = '';

    items += buildDetailItem('Phone', phoneLink);
    items += buildDetailItem('Website', websiteLink);

    if (menuLink) {
        items += buildDetailItem('Menu', menuLink);
    }

    if (bookLink) {
        items += buildDetailItem('Book Online', bookLink);
    }

    return `
        <div class="detail-section">
            <h4 class="detail-section-title">Contact Information</h4>
            <div class="detail-grid">${items}</div>
        </div>
    `;
}

function buildBusinessInfoSection(record) {
    let items = '';

    if (record['Listing Type']) {
        items += buildDetailItem('Listing Type', escapeHtml(record['Listing Type']));
    }

    if (record['Price Range']) {
        items += buildDetailItem('Price Range', escapeHtml(record['Price Range']));
    }

    // Merchant verified
    const verifiedHtml = record['Merchant Verified'] === 'Yes'
        ? '<span class="text-success">✓ Verified</span>'
        : '<span class="text-muted">Not verified</span>';
    items += buildDetailItem('Merchant Verified', verifiedHtml);

    // Business status
    let statusHtml;
    if (record['Permanently Closed'] === 'Yes') {
        statusHtml = '<span class="text-danger">Permanently closed</span>';
    } else if (record['Temporarily Closed'] === 'Yes') {
        statusHtml = '<span class="text-warning">Temporarily closed</span>';
    } else {
        statusHtml = '<span class="text-success">Open</span>';
    }
    items += buildDetailItem('Business Status', statusHtml);

    if (record.Hours) {
        items += buildDetailItem('Business Hours', escapeHtml(record.Hours), true);
    }

    if (record.Description) {
        items += buildDetailItem('Description', escapeHtml(record.Description), true);
    }

    return `
        <div class="detail-section">
            <h4 class="detail-section-title">Business Information</h4>
            <div class="detail-grid">${items}</div>
        </div>
    `;
}

function buildServicesSection(record) {
    const services = [];
    if (record['Dine-In'] === 'Yes') services.push('<span class="badge bg-success">Dine-in</span>');
    if (record.Takeout === 'Yes') services.push('<span class="badge bg-info">Takeout</span>');
    if (record.Delivery === 'Yes') services.push('<span class="badge bg-primary">Delivery</span>');

    if (services.length === 0) return '';

    return `
        <div class="detail-section">
            <h4 class="detail-section-title">Services</h4>
            <div class="d-flex gap-2 flex-wrap">${services.join('')}</div>
        </div>
    `;
}

function buildReviewsSection(record) {
    const review1 = buildReviewItem(record, 1);
    const review2 = buildReviewItem(record, 2);
    const review3 = buildReviewItem(record, 3);

    const hasReviews = review1 || review2 || review3;

    return `
        <div class="detail-section">
            <h4 class="detail-section-title">Reviews</h4>
            ${review1}${review2}${review3}
            ${!hasReviews ? '<p class="text-muted">No reviews</p>' : ''}
        </div>
    `;
}

/**
 * Build a single detail item (label + value)
 */
function buildDetailItem(label, valueHtml, fullWidth) {
    const widthClass = fullWidth ? ' full-width' : '';
    return `
        <div class="detail-item${widthClass}">
            <span class="detail-label">${escapeHtml(label)}</span>
            <span class="detail-value">${valueHtml}</span>
        </div>
    `;
}

/**
 * Build a review item safely
 */
function buildReviewItem(record, num) {
    const text = record[`Review ${num} Text`];
    if (!text) return '';

    const score = record[`Review ${num} Score`];
    const date = record[`Review ${num} Date`];
    const scoreClass = getScoreClass(parseFloat(score));

    return `
        <div class="review-item">
            <div class="d-flex justify-content-between align-items-center mb-1">
                <span class="review-score ${scoreClass}">
                    <i class="bi bi-star-fill me-1"></i>${escapeHtml(score) || '-'}
                </span>
                <small class="text-muted">${escapeHtml(date) || '-'}</small>
            </div>
            <p class="mb-0 small">${escapeHtml(text)}</p>
        </div>
    `;
}

/**
 * Build safe coordinates display
 */
function buildCoordsHtml(record) {
    if (!record.Lat || !record.Long) return '';

    const lat = parseFloat(record.Lat);
    const lng = parseFloat(record.Long);
    if (isNaN(lat) || isNaN(lng)) return '';

    return `
        <div class="detail-meta mt-3">
            <small class="text-muted">
                <i class="bi bi-pin-map me-1"></i>
                ${lat}, ${lng}
            </small>
        </div>
    `;
}

// ============================================
// Edit Record
// ============================================

async function editRecord(id) {
    const safeId = parseInt(id);
    if (isNaN(safeId)) return;

    const record = await DB.getById(safeId);
    if (!record) return;

    document.getElementById('editRecordId').value = record.id;
    document.getElementById('editName').value = record.Name || '';
    document.getElementById('editCategory').value = record.Category || '';
    document.getElementById('editAddress').value = record.Address || '';
    document.getElementById('editCity').value = record.cityExtracted || '';
    document.getElementById('editPhone').value = record.Phone || '';
    document.getElementById('editWebsite').value = record.Website || '';
    document.getElementById('editRating').value = record.Rating || '';
    document.getElementById('editReviews').value = record.Reviews || '';
    document.getElementById('editKeyword').value = record.keyword || '';

    new bootstrap.Modal(document.getElementById('editModal')).show();
}

async function saveEdit() {
    const id = parseInt(document.getElementById('editRecordId').value);
    if (isNaN(id)) return;

    const record = await DB.getById(id);
    if (!record) return;

    record.Name = document.getElementById('editName').value;
    record.Category = document.getElementById('editCategory').value;
    record.Address = document.getElementById('editAddress').value;
    record.cityExtracted = document.getElementById('editCity').value;
    record.Phone = document.getElementById('editPhone').value;
    record.Website = document.getElementById('editWebsite').value;
    record.Rating = document.getElementById('editRating').value;
    record.Reviews = document.getElementById('editReviews').value;
    record.keyword = document.getElementById('editKeyword').value;

    showLoading(true);
    try {
        await DB.update(record);
        bootstrap.Modal.getInstance(document.getElementById('editModal')).hide();
        showToast('Record updated successfully', 'success');
        await loadData();
    } catch (error) {
        showToast('Error updating record', 'danger');
    } finally {
        showLoading(false);
    }
}

// ============================================
// Delete Record
// ============================================

function deleteRecord(id) {
    const safeId = parseInt(id);
    if (isNaN(safeId)) return;

    document.getElementById('deleteRecordId').value = safeId;
    new bootstrap.Modal(document.getElementById('deleteModal')).show();
}

async function confirmDelete() {
    const id = parseInt(document.getElementById('deleteRecordId').value);
    if (isNaN(id)) return;

    showLoading(true);
    try {
        await DB.delete(id);
        bootstrap.Modal.getInstance(document.getElementById('deleteModal')).hide();
        showToast('Record deleted successfully', 'success');
        await loadData();
    } catch (error) {
        showToast('Error deleting record', 'danger');
    } finally {
        showLoading(false);
    }
}
