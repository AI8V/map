// ============================================
// DataMap Pro - City Extraction (English Version)
// Universal Pattern-Based Extraction
// NO country database — works for ANY country
// ============================================

// ============================================
// Main Extraction Function
// ============================================

/**
 * Extract city from a record using universal pattern-based logic.
 * No country selection or country-specific database needed.
 *
 * Strategy:
 *   1. Check if the "City" column already has a value
 *   2. Parse Address field using common worldwide patterns
 *   3. Analyze comma-separated segments
 *   4. Default to "Unknown" if extraction fails
 *
 * @param {Object} record - Record with Address, City, State, ZipCode, etc.
 * @returns {string} - Extracted city name or "Unknown"
 */
function extractCity(record) {
    // Method 1: Check existing City column (rare but possible)
    if (record.City && String(record.City).trim()) {
        const existing = String(record.City).trim();
        return cleanCityName(existing);
    }

    // Method 2: Parse the Address field
    const address = String(record.Address || '').trim();
    if (!address) return 'Unknown';

    // Try each extraction strategy in order of reliability
    const strategies = [
        extractFromStructuredAddress,
        extractFromZipCodePattern,
        extractFromCommaSegments,
        extractFromShortAddress
    ];

    for (const strategy of strategies) {
        const result = strategy(address);
        if (result) {
            return cleanCityName(result);
        }
    }

    return 'Unknown';
}

// ============================================
// Extraction Strategies
// ============================================

/**
 * Strategy 1: Structured address with clear patterns
 * Handles formats like:
 *   "123 Main St, Springfield, IL 62704, United States"
 *   "45 Oxford Road, Manchester, United Kingdom"
 *   "10 Rue de Rivoli, Paris, France"
 *   "Berliner Str. 45, 10115 Berlin, Germany"
 */
function extractFromStructuredAddress(address) {
    const parts = splitAddress(address);
    if (parts.length < 2) return null;

    // Pattern A: "..., City, State/Province ZIP, Country"
    // Example: "123 Main St, Springfield, IL 62704, US"
    if (parts.length >= 4) {
        // Check if second-to-last part looks like "State ZIP" or just "ZIP"
        const secondToLast = parts[parts.length - 2].trim();
        const thirdToLast = parts[parts.length - 3].trim();

        // If second-to-last matches "STATE ZIP" pattern
        if (/^[A-Za-z]{1,3}\s+\d{4,6}/.test(secondToLast) || /^\d{4,6}$/.test(secondToLast)) {
            // City is one step before that
            if (isLikelyCity(thirdToLast)) {
                return thirdToLast;
            }
        }

        // If last part looks like a country and second-to-last is State/Province
        if (isLikelyCountry(parts[parts.length - 1].trim()) && parts.length >= 4) {
            const candidate = thirdToLast;
            if (isLikelyCity(candidate)) {
                return candidate;
            }
        }
    }

    // Pattern B: "..., City, Country" (3+ segments, last is country)
    if (parts.length >= 3) {
        const lastPart = parts[parts.length - 1].trim();
        const secondToLast = parts[parts.length - 2].trim();

        if (isLikelyCountry(lastPart) && isLikelyCity(secondToLast)) {
            return secondToLast;
        }
    }

    // Pattern C: "..., City StateAbbrev, Country"
    // Example: "123 Main St, Springfield IL, United States"
    if (parts.length >= 3) {
        const secondToLast = parts[parts.length - 2].trim();
        const cityFromStateCombo = extractCityFromStateCombo(secondToLast);
        if (cityFromStateCombo) {
            return cityFromStateCombo;
        }
    }

    return null;
}

/**
 * Strategy 2: Address with postal/zip code
 * Handles formats like:
 *   "..., City 12345, ..."
 *   "..., 12345 City, ..."  (European format)
 *   "..., City, STATE 12345"
 */
function extractFromZipCodePattern(address) {
    // Pattern: "City ZIPCODE" before a comma
    const cityBeforeZip = address.match(/,\s*([A-Za-z\u00C0-\u024F\u0600-\u06FF\s.'-]+?)\s+\d{4,6}\s*[,]/);
    if (cityBeforeZip) {
        const candidate = cityBeforeZip[1].trim();
        if (isLikelyCity(candidate)) {
            return candidate;
        }
    }

    // Pattern: "ZIPCODE City" (European: "10115 Berlin")
    const zipBeforeCity = address.match(/,\s*\d{4,6}\s+([A-Za-z\u00C0-\u024F\s.'-]+?)\s*[,]/);
    if (zipBeforeCity) {
        const candidate = zipBeforeCity[1].trim();
        if (isLikelyCity(candidate)) {
            return candidate;
        }
    }

    // Pattern: "State ZIPCODE" at end — city is before it
    const stateZipEnd = address.match(/,\s*([A-Za-z\u00C0-\u024F\u0600-\u06FF\s.'-]+?)\s*,\s*[A-Za-z]{1,3}\s+\d{4,6}\s*$/);
    if (stateZipEnd) {
        const candidate = stateZipEnd[1].trim();
        if (isLikelyCity(candidate)) {
            return candidate;
        }
    }

    // Pattern: "City, ZIPCODE" at end (no country)
    const cityZipEnd = address.match(/,\s*([A-Za-z\u00C0-\u024F\u0600-\u06FF\s.'-]+?)\s+\d{4,6}\s*$/);
    if (cityZipEnd) {
        const candidate = cityZipEnd[1].trim();
        if (isLikelyCity(candidate)) {
            return candidate;
        }
    }

    return null;
}

/**
 * Strategy 3: Comma-separated segment analysis
 * For addresses that don't match structured patterns,
 * analyze segments by position and content.
 */
function extractFromCommaSegments(address) {
    const parts = splitAddress(address);
    if (parts.length < 2) return null;

    // For 2-part addresses: "Street, City" or "City, Country"
    if (parts.length === 2) {
        const first = parts[0].trim();
        const second = parts[1].trim();

        // If second part looks like a country, first might contain city
        if (isLikelyCountry(second)) {
            if (isLikelyCity(first)) {
                return first;
            }
        }

        // Otherwise second part is likely the city/region
        if (isLikelyCity(second) && isLikelyStreet(first)) {
            return second;
        }
    }

    // For 3+ part addresses, try the second segment (index 1)
    // Common format: "Street, City, State/Country"
    if (parts.length >= 3) {
        for (let i = 1; i < parts.length - 1; i++) {
            const segment = parts[i].trim();
            if (isLikelyCity(segment) && !isLikelyStreet(segment)) {
                return segment;
            }
        }
    }

    return null;
}

/**
 * Strategy 4: Short or simple addresses
 * For addresses with minimal structure
 */
function extractFromShortAddress(address) {
    const parts = splitAddress(address);

    // Single segment with no commas — try dash or hyphen separation
    if (parts.length === 1) {
        const dashParts = address.split(/\s*[-–—]\s*/);
        if (dashParts.length >= 2) {
            // Often "City - District" or "District - City"
            for (const part of dashParts) {
                const trimmed = part.trim();
                if (isLikelyCity(trimmed) && !isLikelyStreet(trimmed)) {
                    return trimmed;
                }
            }
        }
    }

    // Last resort: if we have segments, try the last non-country segment
    if (parts.length >= 2) {
        for (let i = parts.length - 1; i >= 0; i--) {
            const segment = parts[i].trim();
            if (!isLikelyCountry(segment) && !isLikelyStreet(segment) && isLikelyCity(segment)) {
                return segment;
            }
        }
    }

    return null;
}

// ============================================
// Helper Functions
// ============================================

/**
 * Split address by commas, filtering empty segments
 */
function splitAddress(address) {
    return address.split(',').map(s => s.trim()).filter(s => s.length > 0);
}

/**
 * Extract city from a "City STATE" combo
 * Example: "Springfield IL" → "Springfield"
 */
function extractCityFromStateCombo(segment) {
    // Pattern: "CityName XX" where XX is 2-letter state code
    const match = segment.match(/^(.+?)\s+[A-Z]{2}$/);
    if (match) {
        const candidate = match[1].trim();
        if (isLikelyCity(candidate)) {
            return candidate;
        }
    }
    return null;
}

/**
 * Check if a string looks like a city name
 * Cities are typically 2-50 chars, don't start with numbers,
 * and don't contain building/street indicators
 */
function isLikelyCity(text) {
    if (!text) return false;
    const trimmed = text.trim();

    // Too short or too long
    if (trimmed.length < 2 || trimmed.length > 60) return false;

    // Starts with a number (likely a street address)
    if (/^\d/.test(trimmed)) return false;

    // Is just a postal code
    if (/^\d{4,6}$/.test(trimmed)) return false;

    // Contains building/unit indicators
    if (/^(Suite|Ste|Apt|Unit|Floor|Fl|Room|Rm|Bldg|Building|#)\s/i.test(trimmed)) return false;

    // Is a pure state/province abbreviation (1-3 uppercase letters)
    if (/^[A-Z]{1,3}$/.test(trimmed)) return false;

    // Contains "Street", "Road", etc. as the main word (likely a street name)
    if (isLikelyStreet(trimmed)) return false;

    return true;
}

/**
 * Check if a string looks like a street address
 */
function isLikelyStreet(text) {
    if (!text) return false;
    const lower = text.toLowerCase().trim();

    // Starts with a number (house number)
    if (/^\d+\s/.test(text)) return true;

    // Contains common street type words
    const streetIndicators = [
        'street', 'st.', 'road', 'rd.', 'avenue', 'ave.', 'ave ',
        'boulevard', 'blvd', 'drive', 'dr.', 'lane', 'ln.',
        'highway', 'hwy', 'freeway', 'fwy',
        'court', 'ct.', 'circle', 'cir',
        'place', 'pl.', 'terrace', 'way',
        'path', 'trail', 'pike', 'route',
        // Arabic street words
        'شارع', 'طريق', 'حي',
        // European
        'strasse', 'straße', 'str.', 'rue', 'via', 'calle',
        'avenida', 'rua', 'ulica', 'sokak', 'cadde',
        // Floor/Building indicators
        'floor', 'building', 'bldg', 'suite', 'unit', 'apt'
    ];

    for (const indicator of streetIndicators) {
        if (lower.includes(indicator)) return true;
    }

    return false;
}

/**
 * Check if a string looks like a country name
 */
function isLikelyCountry(text) {
    if (!text) return false;
    const lower = text.toLowerCase().trim();

    const countries = [
        // English names
        'united states', 'united states of america', 'usa', 'us',
        'united kingdom', 'uk', 'great britain', 'england', 'scotland', 'wales',
        'canada', 'australia', 'new zealand',
        'germany', 'deutschland', 'france', 'italy', 'italia', 'spain', 'españa',
        'portugal', 'netherlands', 'holland', 'belgium', 'belgique',
        'switzerland', 'schweiz', 'suisse', 'austria', 'österreich',
        'sweden', 'sverige', 'norway', 'norge', 'denmark', 'danmark', 'finland',
        'ireland', 'poland', 'polska', 'czech republic', 'czechia',
        'hungary', 'romania', 'bulgaria', 'croatia', 'serbia', 'greece',
        'turkey', 'türkiye', 'turkiye',
        'russia', 'ukraine', 'belarus',
        'china', 'japan', 'south korea', 'korea', 'india', 'pakistan',
        'indonesia', 'malaysia', 'singapore', 'thailand', 'vietnam', 'philippines',
        'bangladesh', 'sri lanka', 'nepal',
        'saudi arabia', 'ksa', 'united arab emirates', 'uae',
        'qatar', 'kuwait', 'bahrain', 'oman', 'jordan', 'iraq', 'iran',
        'egypt', 'morocco', 'algeria', 'tunisia', 'libya', 'sudan',
        'south africa', 'nigeria', 'kenya', 'ghana', 'ethiopia', 'tanzania',
        'brazil', 'brasil', 'mexico', 'méxico', 'argentina', 'colombia',
        'chile', 'peru', 'venezuela', 'ecuador',
        'israel', 'lebanon', 'syria', 'palestine', 'yemen',
        // Arabic names
        'السعودية', 'المملكة العربية السعودية',
        'الإمارات', 'الامارات', 'الإمارات العربية المتحدة',
        'مصر', 'الأردن', 'الاردن', 'العراق', 'الكويت',
        'قطر', 'البحرين', 'عمان', 'سلطنة عمان',
        'المغرب', 'الجزائر', 'تونس', 'ليبيا', 'السودان',
        'لبنان', 'سوريا', 'فلسطين', 'اليمن',
        'تركيا',
        // French names
        'états-unis', 'royaume-uni', 'allemagne', 'espagne', 'italie',
        'pays-bas', 'suède', 'norvège', 'danemark',
        // Common abbreviations
        'uae', 'ksa', 'uk', 'us', 'usa'
    ];

    return countries.includes(lower);
}

/**
 * Clean and normalize a city name
 * - Trim whitespace
 * - Remove trailing postal codes
 * - Remove trailing country names
 * - Normalize common formatting issues
 */
function cleanCityName(name) {
    if (!name) return 'Unknown';

    let cleaned = String(name).trim();

    // Remove leading/trailing quotes
    cleaned = cleaned.replace(/^["']+|["']+$/g, '');

    // Remove trailing postal code
    cleaned = cleaned.replace(/\s+\d{4,6}\s*$/, '');

    // Remove leading postal code
    cleaned = cleaned.replace(/^\d{4,6}\s+/, '');

    // Remove trailing state abbreviation (e.g., "Springfield IL")
    cleaned = cleaned.replace(/\s+[A-Z]{2}$/, '');

    // Trim again
    cleaned = cleaned.trim();

    // Don't return empty or too-short strings
    if (cleaned.length < 2) return 'Unknown';

    // Capitalize first letter of each word for consistency
    cleaned = capitalizeWords(cleaned);

    return cleaned;
}

/**
 * Capitalize the first letter of each word
 * Handles hyphens, apostrophes, and special prefixes
 */
function capitalizeWords(text) {
    if (!text) return '';

    // Don't capitalize if text contains Arabic/non-Latin characters
    if (/[\u0600-\u06FF]/.test(text)) return text;

    // Common lowercase prepositions/articles in city names to keep lowercase
    const lowercaseWords = ['de', 'del', 'di', 'da', 'das', 'dos', 'du', 'des', 'la', 'le', 'les', 'el', 'al', 'van', 'von', 'den', 'der', 'het', 'of', 'the', 'and', 'en', 'et', 'sur', 'upon', 'on', 'in'];

    return text.split(/(\s+)/).map((word, index) => {
        if (/^\s+$/.test(word)) return word; // preserve whitespace

        // Always capitalize first word
        if (index === 0) {
            return word.charAt(0).toUpperCase() + word.slice(1);
        }

        // Keep prepositions lowercase (unless they're the only word)
        if (lowercaseWords.includes(word.toLowerCase())) {
            return word.toLowerCase();
        }

        // Handle hyphenated words: "Saint-Denis" → "Saint-Denis"
        if (word.includes('-')) {
            return word.split('-').map(part =>
                part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
            ).join('-');
        }

        // Handle apostrophe words: "d'Ivoire" → keep as-is if starts with lowercase
        if (word.includes("'") && /^[a-z]'/.test(word)) {
            return word;
        }

        return word.charAt(0).toUpperCase() + word.slice(1);
    }).join('');
}
