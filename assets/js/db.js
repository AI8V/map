// ============================================
// DataMap Pro - Database Layer (IndexedDB)
// English Version
// ============================================

const DB_NAME = 'DataMapPro';
const DB_VERSION = 1;
const STORE_RECORDS = 'records';
const STORE_IMPORTS = 'imports';

// Default timeout for DB operations (ms)
const DB_TIMEOUT = 30000;

let _db = null;

// ============================================
// Core DB Connection
// ============================================
function initDB() {
    return new Promise((resolve, reject) => {
        if (_db) {
            resolve(_db);
            return;
        }

        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = function (event) {
            const database = event.target.result;

            if (!database.objectStoreNames.contains(STORE_RECORDS)) {
                const recordStore = database.createObjectStore(STORE_RECORDS, {
                    keyPath: 'id',
                    autoIncrement: true
                });
                recordStore.createIndex('phone', 'Phone', { unique: false });
                recordStore.createIndex('city', 'cityExtracted', { unique: false });
                recordStore.createIndex('category', 'Category', { unique: false });
                recordStore.createIndex('keyword', 'keyword', { unique: false });
                recordStore.createIndex('name', 'Name', { unique: false });
                recordStore.createIndex('isDuplicate', 'isDuplicate', { unique: false });
            }

            if (!database.objectStoreNames.contains(STORE_IMPORTS)) {
                const importStore = database.createObjectStore(STORE_IMPORTS, {
                    keyPath: 'id',
                    autoIncrement: true
                });
                importStore.createIndex('date', 'date', { unique: false });
                importStore.createIndex('keyword', 'keyword', { unique: false });
            }
        };

        request.onsuccess = function (event) {
            _db = event.target.result;
            _db.onerror = function (e) {
                console.error('Database error:', e.target.error);
            };
            resolve(_db);
        };

        request.onerror = function (event) {
            console.error('Failed to open database:', event.target.error);
            reject(event.target.error);
        };
    });
}

// ============================================
// Timeout Wrapper
// ============================================

/**
 * Wrap a promise with a timeout.
 * If the promise doesn't resolve within the timeout, it rejects.
 *
 * @param {Promise} promise - The promise to wrap
 * @param {number} ms - Timeout in milliseconds
 * @param {string} operationName - Name for error message
 * @returns {Promise}
 */
function withTimeout(promise, ms = DB_TIMEOUT, operationName = 'database operation') {
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
            reject(new Error(`Timeout for ${operationName} (${Math.round(ms / 1000)} seconds)`));
        }, ms);
    });

    return Promise.race([promise, timeoutPromise]).finally(() => {
        clearTimeout(timeoutId);
    });
}

// ============================================
// DB Object - Unified Interface
// ============================================
const DB = {

    // --- Records ---

    async getAll() {
        const database = await initDB();
        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_RECORDS, 'readonly');
            const store = tx.objectStore(STORE_RECORDS);
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'fetching all records');
    },

    async getById(id) {
        const database = await initDB();
        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_RECORDS, 'readonly');
            const store = tx.objectStore(STORE_RECORDS);
            const request = store.get(id);
            request.onsuccess = () => resolve(request.result);
            request.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'fetching record');
    },

    async add(record) {
        const database = await initDB();
        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_RECORDS, 'readwrite');
            const store = tx.objectStore(STORE_RECORDS);
            const request = store.add(record);
            request.onsuccess = () => resolve(request.result);
            request.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'adding record');
    },

    /**
     * Add records in bulk with detailed error handling.
     * Uses batched transactions to handle partial failures gracefully.
     *
     * @param {Array} records - Records to add
     * @param {number} batchSize - Records per transaction batch (default 200)
     * @returns {Object} { added: number, failed: number, errors: Array }
     */
    async addBulk(records, batchSize = 200) {
        if (!records || records.length === 0) {
            return { added: 0, failed: 0, errors: [] };
        }

        const database = await initDB();
        let totalAdded = 0;
        let totalFailed = 0;
        const errors = [];

        // Process in batches to limit damage from transaction failures
        for (let i = 0; i < records.length; i += batchSize) {
            const batch = records.slice(i, i + batchSize);
            const batchNum = Math.floor(i / batchSize) + 1;

            try {
                const batchResult = await withTimeout(new Promise((resolve, reject) => {
                    const tx = database.transaction(STORE_RECORDS, 'readwrite');
                    const store = tx.objectStore(STORE_RECORDS);
                    let count = 0;
                    let batchErrors = [];

                    batch.forEach((record, idx) => {
                        const cleanRecord = { ...record };
                        delete cleanRecord.id;

                        try {
                            const req = store.add(cleanRecord);
                            req.onsuccess = () => count++;
                            req.onerror = (e) => {
                                // Prevent transaction abort on individual record failure
                                e.preventDefault();
                                batchErrors.push({
                                    index: i + idx,
                                    name: cleanRecord.Name || 'Unknown',
                                    error: e.target.error ? e.target.error.message : 'Unknown error'
                                });
                            };
                        } catch (addError) {
                            batchErrors.push({
                                index: i + idx,
                                name: cleanRecord.Name || 'Unknown',
                                error: addError.message
                            });
                        }
                    });

                    tx.oncomplete = () => resolve({ count, errors: batchErrors });
                    tx.onerror = (e) => {
                        // Transaction-level error — entire batch failed
                        reject(new Error(`Batch ${batchNum} failed: ${e.target.error ? e.target.error.message : 'Unknown error'}`));
                    };
                    tx.onabort = (e) => {
                        reject(new Error(`Batch ${batchNum} aborted: ${tx.error ? tx.error.message : 'Unknown error'}`));
                    };
                }), DB_TIMEOUT, `adding batch ${batchNum}`);

                totalAdded += batchResult.count;
                totalFailed += batchResult.errors.length;
                errors.push(...batchResult.errors);

            } catch (batchError) {
                // Entire batch failed — count all as failed
                totalFailed += batch.length;
                errors.push({
                    index: i,
                    name: `Batch ${batchNum} (${batch.length} records)`,
                    error: batchError.message
                });
            }
        }

        return { added: totalAdded, failed: totalFailed, errors };
    },

    async update(record) {
        const database = await initDB();
        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_RECORDS, 'readwrite');
            const store = tx.objectStore(STORE_RECORDS);
            const request = store.put(record);
            request.onsuccess = () => resolve();
            request.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'updating record');
    },

    async delete(id) {
        const database = await initDB();
        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_RECORDS, 'readwrite');
            const store = tx.objectStore(STORE_RECORDS);
            const request = store.delete(id);
            request.onsuccess = () => resolve();
            request.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'deleting record');
    },

    async deleteBulk(ids) {
        const database = await initDB();
        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_RECORDS, 'readwrite');
            const store = tx.objectStore(STORE_RECORDS);
            let count = 0;

            ids.forEach(id => {
                const req = store.delete(id);
                req.onsuccess = () => count++;
            });

            tx.oncomplete = () => resolve(count);
            tx.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'deleting records batch');
    },

    async count() {
        const database = await initDB();
        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_RECORDS, 'readonly');
            const store = tx.objectStore(STORE_RECORDS);
            const request = store.count();
            request.onsuccess = () => resolve(request.result);
            request.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'counting records');
    },

    // ============================================
    // Optimized Paginated Query
    // ============================================

    async getPage(filters = {}, sortBy = 'name', page = 1, limit = 25) {
        const database = await initDB();
        const indexFilter = _pickBestIndex(filters);

        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_RECORDS, 'readonly');
            const store = tx.objectStore(STORE_RECORDS);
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
                    _sortRecords(matched, sortBy);
                    const totalFiltered = matched.length;
                    const start = (page - 1) * limit;
                    const pageRecords = matched.slice(start, start + limit);
                    resolve({ records: pageRecords, totalFiltered });
                }
            };

            source.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'fetching data page');
    },

    async countFiltered(filters = {}) {
        if (!filters.search && !filters.city && !filters.category && !filters.keyword) {
            return this.count();
        }

        const database = await initDB();
        const indexFilter = _pickBestIndex(filters);

        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_RECORDS, 'readonly');
            const store = tx.objectStore(STORE_RECORDS);
            let count = 0;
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
                    if (_matchesAllFilters(cursor.value, filters)) {
                        count++;
                    }
                    cursor.continue();
                } else {
                    resolve(count);
                }
            };

            source.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'counting filtered records');
    },

    async getStatsCursor() {
        const database = await initDB();

        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_RECORDS, 'readonly');
            const store = tx.objectStore(STORE_RECORDS);

            const cities = new Set();
            const categories = new Set();
            const keywords = new Set();
            let totalRecords = 0;
            let totalRating = 0;
            let ratingCount = 0;
            let totalReviews = 0;

            const cursor = store.openCursor();

            cursor.onsuccess = function (event) {
                const c = event.target.result;
                if (c) {
                    const r = c.value;
                    totalRecords++;
                    if (r.cityExtracted) cities.add(r.cityExtracted);
                    if (r.Category) categories.add(r.Category);
                    if (r.keyword) keywords.add(r.keyword);

                    const rating = parseFloat(r.Rating);
                    if (!isNaN(rating) && rating > 0) {
                        totalRating += rating;
                        ratingCount++;
                    }

                    const reviews = parseInt(r.Reviews);
                    if (!isNaN(reviews)) totalReviews += reviews;

                    c.continue();
                } else {
                    resolve({
                        totalRecords,
                        totalCities: cities.size,
                        totalCategories: categories.size,
                        totalKeywords: keywords.size,
                        avgRating: ratingCount > 0 ? (totalRating / ratingCount).toFixed(1) : '0',
                        totalReviews,
                        cities: Array.from(cities).sort(),
                        categories: Array.from(categories).sort(),
                        keywords: Array.from(keywords).sort()
                    });
                }
            };

            cursor.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'calculating statistics');
    },

    async buildDuplicateMaps() {
        const database = await initDB();

        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_RECORDS, 'readonly');
            const store = tx.objectStore(STORE_RECORDS);

            const cidMap = new Map();
            const phoneMap = new Map();
            const nameCityMap = new Map();

            const cursor = store.openCursor();

            cursor.onsuccess = function (event) {
                const c = event.target.result;
                if (c) {
                    const record = c.value;

                    const cid = _cleanVal(record['Listing CID']);
                    if (cid) cidMap.set(cid, record);

                    const phone = _cleanPhone(record.Phone);
                    if (phone) phoneMap.set(phone, record);

                    const nameCity = `${_cleanVal(record.Name)}|||${_cleanVal(record.cityExtracted)}`.toLowerCase();
                    if (record.Name) nameCityMap.set(nameCity, record);

                    c.continue();
                } else {
                    resolve({ cidMap, phoneMap, nameCityMap });
                }
            };

            cursor.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'building duplicate maps');
    },

    async findDuplicates(newRecords) {
        const { cidMap, phoneMap, nameCityMap } = await this.buildDuplicateMaps();

        const duplicates = [];
        const unique = [];

        newRecords.forEach(newRecord => {
            let matchedWith = null;
            let matchType = '';

            const newCid = _cleanVal(newRecord['Listing CID']);
            if (newCid && cidMap.has(newCid)) {
                matchedWith = cidMap.get(newCid);
                matchType = 'Listing CID';
            }

            if (!matchedWith) {
                const newPhone = _cleanPhone(newRecord.Phone);
                if (newPhone && phoneMap.has(newPhone)) {
                    matchedWith = phoneMap.get(newPhone);
                    matchType = 'Phone';
                }
            }

            if (!matchedWith) {
                const newNameCity = `${_cleanVal(newRecord.Name)}|||${_cleanVal(newRecord.cityExtracted)}`.toLowerCase();
                if (newRecord.Name && nameCityMap.has(newNameCity)) {
                    matchedWith = nameCityMap.get(newNameCity);
                    matchType = 'Name + City';
                }
            }

            if (matchedWith) {
                duplicates.push({ newRecord, existingRecord: matchedWith, matchType });
            } else {
                unique.push(newRecord);

                const cid = _cleanVal(newRecord['Listing CID']);
                if (cid) cidMap.set(cid, newRecord);

                const phone = _cleanPhone(newRecord.Phone);
                if (phone) phoneMap.set(phone, newRecord);

                const nameCity = `${_cleanVal(newRecord.Name)}|||${_cleanVal(newRecord.cityExtracted)}`.toLowerCase();
                if (newRecord.Name) nameCityMap.set(nameCity, newRecord);
            }
        });

        return { duplicates, unique };
    },

    // --- Imports ---

    async addImport(importData) {
        const database = await initDB();
        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_IMPORTS, 'readwrite');
            const store = tx.objectStore(STORE_IMPORTS);
            const request = store.add(importData);
            request.onsuccess = () => resolve(request.result);
            request.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'saving import record');
    },

    async getAllImports() {
        const database = await initDB();
        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_IMPORTS, 'readonly');
            const store = tx.objectStore(STORE_IMPORTS);
            const request = store.getAll();
            request.onsuccess = () => {
                const results = request.result.sort((a, b) =>
                    new Date(b.date) - new Date(a.date)
                );
                resolve(results);
            };
            request.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'fetching import history');
    },

    async addBulkImports(imports) {
        const database = await initDB();
        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction(STORE_IMPORTS, 'readwrite');
            const store = tx.objectStore(STORE_IMPORTS);
            let count = 0;

            imports.forEach(imp => {
                const cleanImp = { ...imp };
                delete cleanImp.id;
                const req = store.add(cleanImp);
                req.onsuccess = () => count++;
            });

            tx.oncomplete = () => resolve(count);
            tx.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'importing records');
    },

    // --- Clear All ---

    async clearAll() {
        const database = await initDB();
        return withTimeout(new Promise((resolve, reject) => {
            const tx = database.transaction([STORE_RECORDS, STORE_IMPORTS], 'readwrite');
            tx.objectStore(STORE_RECORDS).clear();
            tx.objectStore(STORE_IMPORTS).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = (e) => reject(e.target.error);
        }), DB_TIMEOUT, 'clearing data');
    },

    // --- Safe Restore (backup before clear) ---

    /**
     * Safely restore data from a backup.
     * Creates an in-memory backup first, then clears and restores.
     * If restore fails, attempts to roll back to the previous data.
     *
     * @param {Object} backupData - { records: [...], imports: [...] }
     * @returns {Object} { success: boolean, recordsRestored: number, importsRestored: number, error?: string }
     */
    async safeRestore(backupData) {
        // Step 1: Create in-memory backup of current data
        let previousRecords = [];
        let previousImports = [];

        try {
            previousRecords = await this.getAll();
            previousImports = await this.getAllImports();
        } catch (backupError) {
            // If we can't even backup, proceed anyway (current data might be corrupted)
            console.warn('Could not backup current data before restore:', backupError);
        }

        // Step 2: Clear current data
        try {
            await this.clearAll();
        } catch (clearError) {
            return {
                success: false,
                recordsRestored: 0,
                importsRestored: 0,
                error: 'Failed to clear current data: ' + clearError.message
            };
        }

        // Step 3: Restore new data
        let recordsRestored = 0;
        let importsRestored = 0;

        try {
            // Restore records
            if (backupData.records && backupData.records.length > 0) {
                const result = await this.addBulk(backupData.records);
                recordsRestored = result.added;

                // If significant failures, warn but don't rollback
                if (result.failed > 0) {
                    console.warn(`Restore: ${result.failed} records failed to restore`);
                }
            }

            // Restore imports
            if (backupData.imports && backupData.imports.length > 0) {
                importsRestored = await this.addBulkImports(backupData.imports);
            }

            return {
                success: true,
                recordsRestored,
                importsRestored,
                error: null
            };

        } catch (restoreError) {
            // Step 4: Rollback — try to restore previous data
            console.error('Restore failed, attempting rollback:', restoreError);

            try {
                await this.clearAll();

                if (previousRecords.length > 0) {
                    await this.addBulk(previousRecords);
                }
                if (previousImports.length > 0) {
                    await this.addBulkImports(previousImports);
                }

                return {
                    success: false,
                    recordsRestored: 0,
                    importsRestored: 0,
                    error: 'Restore failed, previous data rolled back: ' + restoreError.message
                };
            } catch (rollbackError) {
                return {
                    success: false,
                    recordsRestored: 0,
                    importsRestored: 0,
                    error: 'Restore and rollback both failed. Please import backup manually: ' + rollbackError.message
                };
            }
        }
    },

    // --- Statistics ---

    async getStats() {
        return this.getStatsCursor();
    },

    // --- Backup Export ---

    async exportBackup() {
        const records = await this.getAll();
        const imports = await this.getAllImports();

        return {
            version: '1.0',
            exportDate: new Date().toISOString(),
            app: 'DataMap Pro',
            data: { records, imports },
            summary: {
                totalRecords: records.length,
                totalImports: imports.length
            }
        };
    }
};

// ============================================
// Private Helpers
// ============================================
function _cleanVal(val) {
    if (!val) return '';
    return String(val).trim();
}

function _cleanPhone(phone) {
    if (!phone) return '';
    return String(phone).replace(/[\s\-\(\)\+\.]/g, '').trim();
}

function _pickBestIndex(filters) {
    if (filters.keyword) return { indexName: 'keyword', value: filters.keyword };
    if (filters.city) return { indexName: 'city', value: filters.city };
    if (filters.category) return { indexName: 'category', value: filters.category };
    return null;
}

function _matchesAllFilters(record, filters) {
    if (filters.search) {
        const query = filters.search.toLowerCase();
        const searchable = [record.Name, record.Address, record.Phone, record.Category, record.cityExtracted];
        const found = searchable.some(field => field && String(field).toLowerCase().includes(query));
        if (!found) return false;
    }
    if (filters.city && record.cityExtracted !== filters.city) return false;
    if (filters.category && record.Category !== filters.category) return false;
    if (filters.keyword && record.keyword !== filters.keyword) return false;
    return true;
}

function _sortRecords(records, sortBy) {
    records.sort((a, b) => {
        switch (sortBy) {
            case 'name': return (a.Name || '').localeCompare(b.Name || '', 'en');
            case 'rating': return (parseFloat(b.Rating) || 0) - (parseFloat(a.Rating) || 0);
            case 'reviews': return (parseInt(b.Reviews) || 0) - (parseInt(a.Reviews) || 0);
            case 'city': return (a.cityExtracted || '').localeCompare(b.cityExtracted || '', 'en');
            default: return 0;
        }
    });
}
