// ============================================
// Analytics Module - DataMap Pro (English Version)
// ============================================

// ============================================
// Global Variables
// ============================================
let analyticsData = [];
let currentKeywordFilter = 'all';
let currentCityFilter = 'all';
let cityChart = null;
let categoryChart = null;
let ratingChart = null;

// ============================================
// Initialization
// ============================================
document.addEventListener('DOMContentLoaded', async function () {
    await initDB();
    await loadAnalytics();
});

// ============================================
// Data Loading
// ============================================
async function loadAnalytics() {
    showLoading(true);

    try {
        const stats = await DB.getStats();
        updateNavCount(stats.totalRecords);

        if (stats.totalRecords === 0) {
            showEmptyState(true);
            showLoading(false);
            return;
        }

        showEmptyState(false);

        analyticsData = await DB.getAll();

        renderFilters();

        requestAnimationFrame(() => {
            applyFiltersAndRender();
            showLoading(false);
        });

    } catch (error) {
        console.error('Analytics load error:', error);
        showToast('Error loading analytics', 'danger');
        showLoading(false);
    }
}

// ============================================
// Filtering — XSS-safe button rendering
// ============================================
function renderFilters() {
    renderKeywordFilter();
    renderCityFilter();
}

function renderKeywordFilter() {
    const container = document.getElementById('keywordButtons');
    const keywords = [...new Set(analyticsData.map(r => r.keyword).filter(Boolean))].sort();

    // Clear and rebuild using DOM API
    container.innerHTML = '';

    // "All" button
    container.appendChild(buildFilterButton('all', 'All', 'keyword', currentKeywordFilter === 'all', true));

    // Keyword buttons
    keywords.forEach(kw => {
        container.appendChild(buildFilterButton(kw, kw, 'keyword', currentKeywordFilter === kw, false));
    });
}

function renderCityFilter() {
    const container = document.getElementById('cityButtons');
    const cities = [...new Set(analyticsData.map(r => r.cityExtracted).filter(Boolean))].sort();

    container.innerHTML = '';

    // "All" button
    container.appendChild(buildFilterButton('all', 'All', 'city', currentCityFilter === 'all', true));

    // City buttons
    cities.forEach(city => {
        container.appendChild(buildFilterButton(city, city, 'city', currentCityFilter === city, false));
    });
}

/**
 * Build a filter button safely using DOM API instead of innerHTML with escapeJs
 */
function buildFilterButton(value, label, type, isActive, isAll) {
    const btn = document.createElement('button');
    btn.className = `btn ${type}-btn ${isActive ? 'active' : ''}`;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.dataset.filterValue = value;
    btn.dataset.filterType = type;

    if (isAll) {
        const icon = document.createElement('i');
        icon.className = 'bi bi-grid-fill me-1';
        icon.setAttribute('aria-hidden', 'true');
        btn.appendChild(icon);
    }

    btn.appendChild(document.createTextNode(isAll ? ' All' : label));

    // Safe event handler — no string interpolation in onclick
    btn.addEventListener('click', function () {
        if (type === 'keyword') {
            handleKeywordFilter(value, btn);
        } else {
            handleCityFilter(value, btn);
        }
    });

    return btn;
}

function handleKeywordFilter(keyword, btn) {
    currentKeywordFilter = keyword;

    document.querySelectorAll('.keyword-btn').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');

    requestAnimationFrame(() => {
        applyFiltersAndRender();
    });
}

function handleCityFilter(city, btn) {
    currentCityFilter = city;

    document.querySelectorAll('.city-btn').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');

    requestAnimationFrame(() => {
        applyFiltersAndRender();
    });
}

// Keep legacy function names for onclick in HTML (initial "All" buttons)
function filterByKeyword(keyword, btn) {
    handleKeywordFilter(keyword, btn);
}

function filterByCity(city, btn) {
    handleCityFilter(city, btn);
}

function getFilteredData() {
    let data = analyticsData;

    if (currentKeywordFilter !== 'all') {
        data = data.filter(r => r.keyword === currentKeywordFilter);
    }

    if (currentCityFilter !== 'all') {
        data = data.filter(r => r.cityExtracted === currentCityFilter);
    }

    return data;
}

function applyFiltersAndRender() {
    const filtered = getFilteredData();

    updateSummaryCards(filtered);
    renderCrossTable(filtered);
    renderInsights(filtered);
    renderCityChart(filtered);
    renderCategoryChart(filtered);
    renderRatingChart(filtered);
    renderKeywordComparison();
}

// ============================================
// Summary Cards
// ============================================
function updateSummaryCards(data) {
    const cities = new Set();
    const categories = new Set();
    const keywords = new Set();
    let totalRating = 0;
    let ratingCount = 0;

    for (let i = 0; i < data.length; i++) {
        const r = data[i];
        if (r.cityExtracted) cities.add(r.cityExtracted);
        if (r.Category) categories.add(r.Category);
        if (r.keyword) keywords.add(r.keyword);

        const rating = parseFloat(r.Rating);
        if (!isNaN(rating) && rating > 0) {
            totalRating += rating;
            ratingCount++;
        }
    }

    const avgRating = ratingCount > 0
        ? (totalRating / ratingCount).toFixed(1)
        : '0';

    document.getElementById('anTotalRecords').textContent = formatNumber(data.length);
    document.getElementById('anTotalCities').textContent = formatNumber(cities.size);
    document.getElementById('anTotalCategories').textContent = formatNumber(categories.size);
    document.getElementById('anTotalKeywords').textContent = formatNumber(keywords.size);
    document.getElementById('anAvgRating').textContent = avgRating;
}

// ============================================
// Cross Table — XSS-safe
// ============================================
function renderCrossTable(data) {
    const headerEl = document.getElementById('crossTableHeader');
    const bodyEl = document.getElementById('crossTableBody');
    const emptyEl = document.getElementById('crossTableEmpty');

    if (data.length === 0) {
        headerEl.innerHTML = '';
        bodyEl.innerHTML = '';
        emptyEl.classList.remove('d-none');
        return;
    }

    emptyEl.classList.add('d-none');

    const citySet = new Set();
    const categorySet = new Set();
    const crossData = {};
    const cityTotals = {};

    for (let i = 0; i < data.length; i++) {
        const record = data[i];
        const city = record.cityExtracted || 'Unknown';
        const category = record.Category || 'Uncategorized';

        citySet.add(city);
        categorySet.add(category);

        const key = `${category}|||${city}`;
        crossData[key] = (crossData[key] || 0) + 1;
        cityTotals[city] = (cityTotals[city] || 0) + 1;
    }

    const cities = Array.from(citySet).sort();
    const categories = Array.from(categorySet).sort();
    const grandTotal = data.length;

    // Build header
    let headerHtml = `
        <tr>
            <th scope="col" rowspan="2" class="th-category">Category</th>
            ${cities.map(city => `
                <th scope="colgroup" colspan="2" class="th-city">${escapeHtml(city)}</th>
            `).join('')}
            <th scope="colgroup" colspan="2" class="th-total">Total</th>
        </tr>
        <tr>
            ${cities.map(() => `
                <th scope="col" class="th-count">Count</th>
                <th scope="col" class="th-percent">%</th>
            `).join('')}
            <th scope="col" class="th-count">Count</th>
            <th scope="col" class="th-percent">%</th>
        </tr>
    `;
    headerEl.innerHTML = headerHtml;

    // Build body
    const bodyParts = [];

    categories.forEach(category => {
        let categoryTotal = 0;
        const rowParts = [`<tr><td class="td-category">${escapeHtml(category)}</td>`];

        cities.forEach(city => {
            const key = `${category}|||${city}`;
            const count = crossData[key] || 0;
            const total = cityTotals[city] || 1;
            const percentage = ((count / total) * 100).toFixed(1);
            categoryTotal += count;

            const percentClass = getPercentageClass(parseFloat(percentage));

            rowParts.push(`<td class="td-count">${count}</td>`);
            rowParts.push(`<td class="td-percent ${percentClass}">${percentage}%</td>`);
        });

        const rowPercentage = ((categoryTotal / grandTotal) * 100).toFixed(1);
        rowParts.push(`<td class="td-count fw-bold">${categoryTotal}</td>`);
        rowParts.push(`<td class="td-percent fw-bold">${rowPercentage}%</td>`);
        rowParts.push('</tr>');

        bodyParts.push(rowParts.join(''));
    });

    // Total row
    const totalParts = ['<tr class="total-row"><td class="fw-bold">Total</td>'];
    cities.forEach(city => {
        const total = cityTotals[city] || 0;
        const percentage = ((total / grandTotal) * 100).toFixed(1);
        totalParts.push(`<td class="fw-bold">${total}</td>`);
        totalParts.push(`<td class="fw-bold">${percentage}%</td>`);
    });
    totalParts.push(`<td class="fw-bold">${grandTotal}</td>`);
    totalParts.push('<td class="fw-bold">100%</td>');
    totalParts.push('</tr>');

    bodyParts.push(totalParts.join(''));

    bodyEl.innerHTML = bodyParts.join('');
}

// ============================================
// Insights — XSS-safe with buildInsightText
// ============================================
function renderInsights(data) {
    const container = document.getElementById('insightsContainer');

    if (data.length === 0) {
        container.innerHTML = '';
        const p = document.createElement('p');
        p.className = 'text-muted text-center py-3';
        p.textContent = 'Not enough data for analysis';
        container.appendChild(p);
        return;
    }

    // Single pass to gather all insight data
    const cityCounts = {};
    const categoryCounts = {};
    const cityRatings = {};
    const keywords = new Set();
    let totalRating = 0;
    let ratingCount = 0;
    let lowRatedCount = 0;
    let noWebsiteCount = 0;

    for (let i = 0; i < data.length; i++) {
        const r = data[i];
        const city = r.cityExtracted || 'Unknown';
        const cat = r.Category || 'Uncategorized';

        cityCounts[city] = (cityCounts[city] || 0) + 1;
        categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;

        if (r.keyword) keywords.add(r.keyword);

        const rating = parseFloat(r.Rating);
        if (!isNaN(rating) && rating > 0) {
            totalRating += rating;
            ratingCount++;

            if (!cityRatings[city]) cityRatings[city] = { sum: 0, count: 0 };
            cityRatings[city].sum += rating;
            cityRatings[city].count++;

            if (rating < 3.5) lowRatedCount++;
        }

        if (!r.Website || String(r.Website).trim() === '') {
            noWebsiteCount++;
        }
    }

    const insights = [];

    // 1. Top city
    const topCity = Object.entries(cityCounts).sort((a, b) => b[1] - a[1])[0];
    if (topCity) {
        insights.push({
            type: 'info',
            icon: 'geo-alt-fill',
            text: buildInsightText('Top city: {0} with {1} records', [topCity[0], topCity[1]])
        });
    }

    // 2. Top category
    const topCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0];
    if (topCategory) {
        const percent = ((topCategory[1] / data.length) * 100).toFixed(1);
        insights.push({
            type: 'success',
            icon: 'tag-fill',
            text: buildInsightText('Most common category: {0} at {1}', [topCategory[0], percent + '%'])
        });
    }

    // 3. Average rating
    if (ratingCount > 0) {
        const avg = (totalRating / ratingCount).toFixed(1);
        insights.push({
            type: 'warning',
            icon: 'star-fill',
            text: buildInsightText('Average rating: {0} out of 5 ({1} rated)', [avg, ratingCount])
        });
    }

    // 4. City with highest avg rating
    const cityAvgs = Object.entries(cityRatings)
        .filter(([_, d]) => d.count >= 3)
        .map(([city, d]) => ({
            city,
            avg: (d.sum / d.count).toFixed(1),
            count: d.count
        }))
        .sort((a, b) => b.avg - a.avg);

    if (cityAvgs.length >= 2) {
        insights.push({
            type: 'info',
            icon: 'trophy-fill',
            text: buildInsightText('Highest avg rating: {0} with {1} avg', [cityAvgs[0].city, cityAvgs[0].avg])
        });
    }

    // 5. Keywords count
    if (keywords.size > 1) {
        insights.push({
            type: 'primary',
            icon: 'key-fill',
            text: buildInsightText('Searched with {0} different keywords', [keywords.size])
        });
    }

    // 6. Low rated
    if (lowRatedCount > 0) {
        const percent = ((lowRatedCount / data.length) * 100).toFixed(1);
        insights.push({
            type: 'danger',
            icon: 'graph-down-arrow',
            text: buildInsightText('{0} businesses rated below 3.5 ({1})', [lowRatedCount, percent + '%'])
        });
    }

    // 7. No website
    if (noWebsiteCount > 0) {
        const percent = ((noWebsiteCount / data.length) * 100).toFixed(1);
        insights.push({
            type: 'warning',
            icon: 'globe2',
            text: buildInsightText('{0} businesses without website ({1})', [noWebsiteCount, percent + '%'])
        });
    }

    // Build insights using DOM API
    container.innerHTML = '';

    insights.forEach(insight => {
        const article = document.createElement('article');
        article.className = `insight-item ${escapeAttr(insight.type)}`;
        article.setAttribute('role', 'listitem');

        const icon = document.createElement('i');
        icon.className = `bi bi-${escapeAttr(insight.icon)} me-2`;
        icon.setAttribute('aria-hidden', 'true');

        const span = document.createElement('span');
        span.innerHTML = insight.text;

        article.appendChild(icon);
        article.appendChild(span);
        container.appendChild(article);
    });
}

// ============================================
// Charts
// ============================================
const CHART_COLORS = [
    '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
    '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1',
    '#14b8a6', '#e11d48', '#7c3aed', '#059669', '#d97706'
];

function renderCityChart(data) {
    const ctx = document.getElementById('cityChart');
    if (!ctx) return;

    if (cityChart) cityChart.destroy();

    const cityCounts = {};
    for (let i = 0; i < data.length; i++) {
        const city = data[i].cityExtracted || 'Unknown';
        cityCounts[city] = (cityCounts[city] || 0) + 1;
    }

    const sorted = Object.entries(cityCounts).sort((a, b) => b[1] - a[1]).slice(0, 15);

    if (sorted.length === 0) return;

    cityChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: sorted.map(c => c[0]),
            datasets: [{
                label: 'Record count',
                data: sorted.map(c => c[1]),
                backgroundColor: CHART_COLORS.slice(0, sorted.length),
                borderRadius: 8,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            indexAxis: sorted.length > 8 ? 'y' : 'x',
            animation: { duration: 400 },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function (context) {
                            const total = data.length;
                            const value = context.parsed[sorted.length > 8 ? 'x' : 'y'];
                            const percent = ((value / total) * 100).toFixed(1);
                            return `${value} records (${percent}%)`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { color: '#94a3b8', font: { family: 'Inter' } },
                    grid: { color: '#334155' }
                },
                x: {
                    ticks: { color: '#94a3b8', font: { family: 'Inter' } },
                    grid: { color: '#334155' }
                }
            }
        }
    });
}

function renderCategoryChart(data) {
    const ctx = document.getElementById('categoryChart');
    if (!ctx) return;

    if (categoryChart) categoryChart.destroy();

    const categoryCounts = {};
    for (let i = 0; i < data.length; i++) {
        const cat = data[i].Category || 'Uncategorized';
        categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    }

    const sorted = Object.entries(categoryCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

    if (sorted.length === 0) return;

    categoryChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: sorted.map(c => c[0]),
            datasets: [{
                data: sorted.map(c => c[1]),
                backgroundColor: CHART_COLORS.slice(0, sorted.length),
                borderWidth: 0,
                hoverOffset: 10
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            cutout: '55%',
            animation: { duration: 400 },
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        font: { family: 'Inter', size: 11 },
                        boxWidth: 12,
                        color: '#cbd5e1',
                        padding: 10
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function (context) {
                            const total = sorted.reduce((a, b) => a + b[1], 0);
                            const percent = ((context.parsed / total) * 100).toFixed(1);
                            return `${context.label}: ${context.parsed} (${percent}%)`;
                        }
                    }
                }
            }
        }
    });
}

function renderRatingChart(data) {
    const ctx = document.getElementById('ratingChart');
    if (!ctx) return;

    if (ratingChart) ratingChart.destroy();

    const rangeCounts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < data.length; i++) {
        const rating = parseFloat(data[i].Rating);
        if (isNaN(rating) || rating === 0) {
            rangeCounts[5]++;
        } else if (rating >= 4.5) {
            rangeCounts[0]++;
        } else if (rating >= 4) {
            rangeCounts[1]++;
        } else if (rating >= 3) {
            rangeCounts[2]++;
        } else if (rating >= 2) {
            rangeCounts[3]++;
        } else {
            rangeCounts[4]++;
        }
    }

    const ratingData = [
        { label: '5 Stars', count: rangeCounts[0], color: '#10b981' },
        { label: '4 - 4.5', count: rangeCounts[1], color: '#3b82f6' },
        { label: '3 - 4', count: rangeCounts[2], color: '#f59e0b' },
        { label: '2 - 3', count: rangeCounts[3], color: '#f97316' },
        { label: 'Below 2', count: rangeCounts[4], color: '#ef4444' }
    ];

    if (rangeCounts[5] > 0) {
        ratingData.push({ label: 'No rating', count: rangeCounts[5], color: '#64748b' });
    }

    ratingChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ratingData.map(r => r.label),
            datasets: [{
                label: 'Business count',
                data: ratingData.map(r => r.count),
                backgroundColor: ratingData.map(r => r.color),
                borderRadius: 8,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            animation: { duration: 400 },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function (context) {
                            const total = data.length;
                            const percent = ((context.parsed.y / total) * 100).toFixed(1);
                            return `${context.parsed.y} businesses (${percent}%)`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { color: '#94a3b8', font: { family: 'Inter' } },
                    grid: { color: '#334155' }
                },
                x: {
                    ticks: { color: '#94a3b8', font: { family: 'Inter' } },
                    grid: { display: false }
                }
            }
        }
    });
}

// ============================================
// Keyword Comparison — XSS-safe
// ============================================
function renderKeywordComparison() {
    const bodyEl = document.getElementById('keywordCompareBody');
    const keywords = [...new Set(analyticsData.map(r => r.keyword).filter(Boolean))].sort();

    if (keywords.length === 0) {
        bodyEl.innerHTML = '';
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.setAttribute('colspan', '4');
        td.className = 'text-center text-muted py-3';
        td.textContent = 'No data';
        tr.appendChild(td);
        bodyEl.appendChild(tr);
        return;
    }

    // Pre-group data by keyword in a single pass
    const kwGroups = {};
    for (let i = 0; i < analyticsData.length; i++) {
        const r = analyticsData[i];
        if (!r.keyword) continue;
        if (!kwGroups[r.keyword]) {
            kwGroups[r.keyword] = { cities: new Set(), ratings: [], count: 0 };
        }
        const group = kwGroups[r.keyword];
        group.count++;
        if (r.cityExtracted) group.cities.add(r.cityExtracted);
        const rating = parseFloat(r.Rating);
        if (!isNaN(rating) && rating > 0) group.ratings.push(rating);
    }

    // Build table using DOM API
    const fragment = document.createDocumentFragment();

    keywords.forEach(kw => {
        const group = kwGroups[kw];
        if (!group) return;

        const avgRating = group.ratings.length > 0
            ? (group.ratings.reduce((a, b) => a + b, 0) / group.ratings.length).toFixed(1)
            : '-';

        const tr = document.createElement('tr');

        // Keyword cell
        const tdKw = document.createElement('td');
        tdKw.className = 'fw-bold';
        const kwIcon = document.createElement('i');
        kwIcon.className = 'bi bi-key me-1 text-warning';
        kwIcon.setAttribute('aria-hidden', 'true');
        tdKw.appendChild(kwIcon);
        tdKw.appendChild(document.createTextNode(' ' + kw));
        tr.appendChild(tdKw);

        // Count cell
        const tdCount = document.createElement('td');
        tdCount.textContent = formatNumber(group.count);
        tr.appendChild(tdCount);

        // Cities cell
        const tdCities = document.createElement('td');
        tdCities.textContent = String(group.cities.size);
        tr.appendChild(tdCities);

        // Rating cell
        const tdRating = document.createElement('td');
        const ratingSpan = document.createElement('span');
        ratingSpan.className = 'rating-badge-sm';
        const starIcon = document.createElement('i');
        starIcon.className = 'bi bi-star-fill me-1';
        starIcon.setAttribute('aria-hidden', 'true');
        ratingSpan.appendChild(starIcon);
        ratingSpan.appendChild(document.createTextNode(' ' + avgRating));
        tdRating.appendChild(ratingSpan);
        tr.appendChild(tdRating);

        fragment.appendChild(tr);
    });

    bodyEl.innerHTML = '';
    bodyEl.appendChild(fragment);
}

// ============================================
// Utility Functions
// ============================================
function getPercentageClass(percentage) {
    if (percentage >= 25) return 'percent-high';
    if (percentage >= 10) return 'percent-medium';
    return 'percent-low';
}

/**
 * Toggle empty state vs analytics content
 * @param {boolean} show - true = show empty state, false = show analytics content
 */
function showEmptyState(show) {
    const emptyEl = document.getElementById('analyticsEmpty');
    const contentEl = document.getElementById('analyticsContent');

    if (show) {
        emptyEl.classList.remove('d-none');
        contentEl.classList.add('d-none');
    } else {
        emptyEl.classList.add('d-none');
        contentEl.classList.remove('d-none');
    }
}
