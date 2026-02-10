// ============================================
// Export Module - DataMap Pro (English Version)
// ============================================

// ============================================
// Global Variables
// ============================================
let restoreFileData = null;

// All available columns with English labels
const ALL_COLUMNS = [
    { key: 'Name', label: 'Name', group: 'basic' },
    { key: 'Address', label: 'Full Address', group: 'basic' },
    { key: 'Street Address', label: 'Street Address', group: 'basic' },
    { key: 'cityExtracted', label: 'City', group: 'basic' },
    { key: 'State', label: 'State/Region', group: 'basic' },
    { key: 'ZipCode', label: 'Zip Code', group: 'basic' },
    { key: 'Plus Code', label: 'Plus Code', group: 'basic' },
    { key: 'Phone', label: 'Phone', group: 'contact' },
    { key: 'Website', label: 'Website', group: 'contact' },
    { key: 'Menu', label: 'Menu', group: 'contact' },
    { key: 'Book Online', label: 'Book Online', group: 'contact' },
    { key: 'Category', label: 'Category', group: 'info' },
    { key: 'Listing Type', label: 'Listing Type', group: 'info' },
    { key: 'Rating', label: 'Rating', group: 'info' },
    { key: 'Reviews', label: 'Reviews', group: 'info' },
    { key: 'Price Range', label: 'Price Range', group: 'info' },
    { key: 'Hours', label: 'Hours', group: 'info' },
    { key: 'Description', label: 'Description', group: 'info' },
    { key: 'Merchant Verified', label: 'Merchant Verified', group: 'status' },
    { key: 'Permanently Closed', label: 'Permanently Closed', group: 'status' },
    { key: 'Temporarily Closed', label: 'Temporarily Closed', group: 'status' },
    { key: 'Dine-In', label: 'Dine-In', group: 'services' },
    { key: 'Takeout', label: 'Takeout', group: 'services' },
    { key: 'Delivery', label: 'Delivery', group: 'services' },
    { key: 'Image URL', label: 'Image URL', group: 'technical' },
    { key: 'Listing CID', label: 'Listing CID', group: 'technical' },
    { key: 'Lat', label: 'Latitude', group: 'technical' },
    { key: 'Long', label: 'Longitude', group: 'technical' },
    { key: 'Possible Virtual Tour', label: 'Virtual Tour', group: 'technical' },
    { key: 'Listing URL', label: 'Google Maps URL', group: 'technical' },
    { key: 'Review 1 Text', label: 'Review 1 Text', group: 'reviews' },
    { key: 'Review 1 Score', label: 'Review 1 Score', group: 'reviews' },
    { key: 'Review 1 Date', label: 'Review 1 Date', group: 'reviews' },
    { key: 'Review 2 Text', label: 'Review 2 Text', group: 'reviews' },
    { key: 'Review 2 Score', label: 'Review 2 Score', group: 'reviews' },
    { key: 'Review 2 Date', label: 'Review 2 Date', group: 'reviews' },
    { key: 'Review 3 Text', label: 'Review 3 Text', group: 'reviews' },
    { key: 'Review 3 Score', label: 'Review 3 Score', group: 'reviews' },
    { key: 'Review 3 Date', label: 'Review 3 Date', group: 'reviews' },
    { key: 'keyword', label: 'Keyword', group: 'meta' },
    { key: 'importDate', label: 'Import Date', group: 'meta' },
    { key: 'isDuplicate', label: 'Duplicate', group: 'meta' }
];

// Export templates
const TEMPLATES = {
    contact: ['Name', 'Phone', 'cityExtracted', 'Category'],
    marketing: ['Name', 'Phone', 'Website', 'cityExtracted', 'Category', 'Rating', 'Reviews', 'keyword'],
    brief: ['Name', 'Address', 'Phone', 'Website', 'Category', 'Rating', 'cityExtracted']
};

// ============================================
// Initialization
// ============================================
document.addEventListener('DOMContentLoaded', async function () {
    await initDB();
    await loadExportPage();
    renderColumnsSelector();
    setupRestoreZone();
    setupClearConfirmation();
});

// ============================================
// Page Loading
// ============================================
async function loadExportPage() {
    try {
        const stats = await DB.getStats();
        const totalCount = stats.totalRecords;

        updateNavCount(totalCount);
        document.getElementById('fullExportCount').textContent = formatNumber(totalCount);

        const emptyState = document.getElementById('exportEmpty');
        const cardsContainer = document.getElementById('exportCardsContainer');

        if (totalCount === 0) {
            emptyState.classList.remove('d-none');
            cardsContainer.classList.add('d-none');
        } else {
            emptyState.classList.add('d-none');
            cardsContainer.classList.remove('d-none');

            // Only load filters when there's data
            loadFilterDropdowns(stats);
            updateFilteredCount();
        }

    } catch (error) {
        console.error('Export page load error:', error);
        showToast('Error loading data', 'danger');
    }
}

function loadFilterDropdowns(stats) {
    populateSelect('exportCityFilter', stats.cities, 'All Cities');
    populateSelect('exportCategoryFilter', stats.categories, 'All Categories');
    populateSelect('exportKeywordFilter', stats.keywords, 'All Keywords');

    // Add change listeners
    document.getElementById('exportCityFilter').addEventListener('change', updateFilteredCount);
    document.getElementById('exportCategoryFilter').addEventListener('change', updateFilteredCount);
    document.getElementById('exportKeywordFilter').addEventListener('change', updateFilteredCount);
}

function populateSelect(id, options, defaultText) {
    const select = document.getElementById(id);
    select.innerHTML = `<option value="">${defaultText}</option>`;
    options.forEach(opt => {
        const option = document.createElement('option');
        option.value = opt;
        option.textContent = opt;
        select.appendChild(option);
    });
}

/**
 * Count filtered records using DB.countFiltered instead of filtering in-memory
 */
async function updateFilteredCount() {
    try {
        const filters = getExportFilters();
        const count = await DB.countFiltered(filters);
        document.getElementById('filteredExportCount').textContent = formatNumber(count);
    } catch (error) {
        console.error('Count error:', error);
    }
}

function getExportFilters() {
    return {
        city: document.getElementById('exportCityFilter').value || undefined,
        category: document.getElementById('exportCategoryFilter').value || undefined,
        keyword: document.getElementById('exportKeywordFilter').value || undefined
    };
}

/**
 * Fetch filtered data from DB on-demand (only when exporting)
 */
async function fetchFilteredData() {
    const filters = getExportFilters();

    // If no filters, get all
    if (!filters.city && !filters.category && !filters.keyword) {
        return DB.getAll();
    }

    // Use cursor-based filtered fetch
    const database = await initDB();

    return new Promise((resolve, reject) => {
        const tx = database.transaction('records', 'readonly');
        const store = tx.objectStore('records');

        const indexFilter = _pickBestIndex(filters);
        const matched = [];
        let source;

        if (indexFilter) {
            const index = store.index(indexFilter.indexName);
            const keyRange = IDBKeyRange.only(indexFilter.value);
            source = index.openCursor(keyRange);
        } else {
            source = store.openCursor();
        }

        source.onsuccess = function (event) {
            const cursor = event.target.result;
            if (cursor) {
                const record = cursor.value;
                if (_matchesAllFilters(record, filters)) {
                    matched.push(record);
                }
                cursor.continue();
            } else {
                resolve(matched);
            }
        };

        source.onerror = (e) => reject(e.target.error);
    });
}

// ============================================
// Columns Selector
// ============================================
function renderColumnsSelector() {
    const grid = document.getElementById('columnsGrid');

    const groups = {
        basic: 'Basic Information',
        contact: 'Contact',
        info: 'Business Information',
        status: 'Status',
        services: 'Services',
        technical: 'Technical Data',
        reviews: 'Reviews',
        meta: 'Tool Data'
    };

    let html = '';

    Object.entries(groups).forEach(([groupKey, groupLabel]) => {
        const groupColumns = ALL_COLUMNS.filter(c => c.group === groupKey);
        if (groupColumns.length === 0) return;

        html += `<div class="column-group">`;
        html += `<p class="column-group-label">${groupLabel}</p>`;

        groupColumns.forEach(col => {
            html += `
                <label class="column-checkbox">
                    <input type="checkbox" class="form-check-input column-check" 
                           value="${col.key}" checked>
                    <span>${col.label}</span>
                </label>
            `;
        });

        html += `</div>`;
    });

    grid.innerHTML = html;
}

function selectAllColumns(select) {
    document.querySelectorAll('.column-check').forEach(cb => {
        cb.checked = select;
    });
}

function getSelectedColumns() {
    const selected = [];
    document.querySelectorAll('.column-check:checked').forEach(cb => {
        selected.push(cb.value);
    });
    return selected;
}

// ============================================
// Templates
// ============================================
function applyTemplate(templateName) {
    const template = TEMPLATES[templateName];
    if (!template) return;

    document.querySelectorAll('.column-check').forEach(cb => {
        cb.checked = template.includes(cb.value);
    });

    showToast('Template applied', 'info');
}

// ============================================
// Export Functions — Data loaded on-demand
// ============================================
async function exportFull(format) {
    showLoading(true, 'Preparing export...');

    try {
        const data = await DB.getAll();

        if (data.length === 0) {
            showToast('No data to export', 'warning');
            return;
        }

        const columns = ALL_COLUMNS.map(c => c.key);
        const headers = ALL_COLUMNS.map(c => c.label);

        generateExportFile(data, columns, headers, `DataMap_Full_Export`, format);

    } catch (error) {
        console.error('Full export error:', error);
        showToast('Error during export', 'danger');
    } finally {
        showLoading(false);
    }
}

async function exportCustom(format) {
    const selectedKeys = getSelectedColumns();
    if (selectedKeys.length === 0) {
        showToast('Select at least one column', 'warning');
        return;
    }

    showLoading(true, 'Preparing export...');

    try {
        const data = await DB.getAll();

        if (data.length === 0) {
            showToast('No data to export', 'warning');
            return;
        }

        const selectedColumns = ALL_COLUMNS.filter(c => selectedKeys.includes(c.key));
        const columns = selectedColumns.map(c => c.key);
        const headers = selectedColumns.map(c => c.label);

        generateExportFile(data, columns, headers, `DataMap_Custom_Export`, format);

    } catch (error) {
        console.error('Custom export error:', error);
        showToast('Error during export', 'danger');
    } finally {
        showLoading(false);
    }
}

async function exportFiltered(format) {
    showLoading(true, 'Preparing filtered export...');

    try {
        const data = await fetchFilteredData();

        if (data.length === 0) {
            showToast('No data matching the filter', 'warning');
            return;
        }

        const columns = ALL_COLUMNS.map(c => c.key);
        const headers = ALL_COLUMNS.map(c => c.label);

        generateExportFile(data, columns, headers, `DataMap_Filtered_Export`, format);

    } catch (error) {
        console.error('Filtered export error:', error);
        showToast('Error during export', 'danger');
    } finally {
        showLoading(false);
    }
}

function generateExportFile(data, columns, headers, fileNameBase, format) {
    try {
        const rows = data.map(record => {
            return columns.map(col => {
                const value = record[col];
                if (value === undefined || value === null) return '';
                return String(value);
            });
        });

        const sheetData = [headers, ...rows];
        const ws = XLSX.utils.aoa_to_sheet(sheetData);

        // Set column widths
        ws['!cols'] = headers.map(h => ({ wch: Math.max(h.length * 2, 15) }));

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Data');

        const dateStr = new Date().toISOString().slice(0, 10);
        const fileName = `${fileNameBase}_${dateStr}`;

        if (format === 'csv') {
            XLSX.writeFile(wb, `${fileName}.csv`, { bookType: 'csv' });
        } else {
            XLSX.writeFile(wb, `${fileName}.xlsx`, { bookType: 'xlsx' });
        }

        showToast(`${formatNumber(data.length)} records exported successfully`, 'success');

    } catch (error) {
        console.error('Export error:', error);
        showToast('Error during export', 'danger');
    }
}

// ============================================
// Backup & Restore
// ============================================
async function exportBackup() {
    showLoading(true, 'Preparing backup...');

    try {
        const records = await DB.getAll();
        const imports = await DB.getAllImports();

        const backup = {
            version: '1.0',
            exportDate: new Date().toISOString(),
            app: 'DataMap Pro',
            data: {
                records: records,
                imports: imports
            },
            summary: {
                totalRecords: records.length,
                totalImports: imports.length
            }
        };

        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const dateStr = new Date().toISOString().slice(0, 10);

        link.href = url;
        link.download = `DataMap_Backup_${dateStr}.json`;
        link.click();

        URL.revokeObjectURL(url);

        showToast(`Backup exported (${formatNumber(records.length)} records)`, 'success');

    } catch (error) {
        console.error('Backup error:', error);
        showToast('Error during export', 'danger');
    } finally {
        showLoading(false);
    }
}

function setupRestoreZone() {
    const zone = document.getElementById('restoreZone');
    const input = document.getElementById('restoreInput');

    zone.addEventListener('click', () => input.click());
    zone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            input.click();
        }
    });

    input.addEventListener('change', handleRestoreFile);
}

function handleRestoreFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (!file.name.endsWith('.json')) {
        showToast('Please select a JSON file', 'warning');
        return;
    }

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const data = JSON.parse(e.target.result);

            // Validate backup format
            if (!data.app || data.app !== 'DataMap Pro' || !data.data || !data.data.records) {
                showToast('Invalid backup file', 'danger');
                return;
            }

            restoreFileData = data;

            // Show preview — safe DOM API
            const preview = document.getElementById('restorePreview');
            preview.innerHTML = '';

            const info = document.createElement('div');
            info.className = 'restore-info';

            const items = [
                { label: 'Backup Date', value: formatDate(data.exportDate) },
                { label: 'Total Records', value: formatNumber(data.summary.totalRecords) },
                { label: 'Total Imports', value: formatNumber(data.summary.totalImports) }
            ];

            items.forEach(item => {
                const p = document.createElement('p');
                const strong = document.createElement('strong');
                strong.textContent = item.label + ': ';
                p.appendChild(strong);
                p.appendChild(document.createTextNode(item.value));
                info.appendChild(p);
            });

            preview.appendChild(info);

            new bootstrap.Modal(document.getElementById('restoreModal')).show();

        } catch (error) {
            console.error('Parse error:', error);
            showToast('Backup file is corrupted', 'danger');
        }
    };

    reader.readAsText(file);

    // Reset input
    event.target.value = '';
}

async function confirmRestore() {
    if (!restoreFileData) return;

    showLoading(true, 'Restoring data...');

    try {
        const result = await DB.safeRestore({
            records: restoreFileData.data.records || [],
            imports: restoreFileData.data.imports || []
        });

        bootstrap.Modal.getInstance(document.getElementById('restoreModal')).hide();

        if (result.success) {
            showToast(
                `${formatNumber(result.recordsRestored)} records restored successfully`,
                'success'
            );
        } else {
            showToast(result.error, 'danger');
        }

        restoreFileData = null;

        // Reload page data
        await loadExportPage();

    } catch (error) {
        console.error('Restore error:', error);
        showToast('Unexpected error during restore: ' + error.message, 'danger');
    } finally {
        showLoading(false);
    }
}

// ============================================
// Clear All Data
// ============================================
function setupClearConfirmation() {
    const input = document.getElementById('clearConfirmInput');
    const btn = document.getElementById('btnConfirmClear');

    input.addEventListener('input', function () {
        btn.disabled = this.value.trim() !== 'DELETE';
    });
}

async function clearAllData() {
    const totalCount = await DB.count();
    document.getElementById('clearCount').textContent = formatNumber(totalCount);
    document.getElementById('clearConfirmInput').value = '';
    document.getElementById('btnConfirmClear').disabled = true;

    new bootstrap.Modal(document.getElementById('clearModal')).show();
}

async function confirmClearAll() {
    showLoading(true, 'Clearing data...');

    try {
        await DB.clearAll();

        bootstrap.Modal.getInstance(document.getElementById('clearModal')).hide();

        showToast('All data cleared successfully', 'success');

        // Reload
        await loadExportPage();

    } catch (error) {
        console.error('Clear error:', error);
        showToast('Error during clearing', 'danger');
    } finally {
        showLoading(false);
    }
}

// ============================================
// Utility Functions
// ============================================
function formatDate(dateStr) {
    if (!dateStr) return '-';
    try {
        return new Date(dateStr).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return dateStr;
    }
}
