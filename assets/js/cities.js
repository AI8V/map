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
 *   2. Parse Address field using dash-separated pattern (Google Maps export format)
 *   3. Parse Address field using comma-separated patterns
 *   4. Analyze segments generically
 *   5. Default to "Unknown" if extraction fails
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
        extractFromDashSeparated,
        extractFromCommaSeparated,
        extractFromZipCodePattern,
        extractFromGenericSegments
    ];

    for (const strategy of strategies) {
        const result = strategy(address);
        if (result && isValidCityResult(result)) {
            return cleanCityName(result);
        }
    }

    return 'Unknown';
}

// ============================================
// Strategy 1: Dash-Separated (Google Maps Export Format)
// ============================================

/**
 * Google Maps export tool uses dash-separated addresses:
 *   "[Details] - [District] - [City] - [Country]"
 *   "[Details] - [SubArea] - [District] - [City] - [Country]"
 *
 * The city is the segment right before the country (last segment).
 */
function extractFromDashSeparated(address) {
    // Split by " - " (dash surrounded by spaces)
    const parts = address.split(/\s+-\s+/).map(s => s.trim()).filter(s => s.length > 0);

    if (parts.length < 2) return null;

    // Check if the last segment is a known country
    const lastPart = parts[parts.length - 1];

    if (isLikelyCountry(lastPart)) {
        // City is the segment before the country
        if (parts.length >= 3) {
            const cityCandidate = parts[parts.length - 2];

            // Validate: the candidate should look like a city, not a street/building
            if (isValidCityCandidate(cityCandidate)) {
                return cityCandidate;
            }

            // Sometimes the pattern is deeper: ... - SubDistrict - District - City - Country
            // If the candidate before country looks like a district/neighborhood,
            // try going one more level up
            if (parts.length >= 4) {
                const oneLevelUp = parts[parts.length - 3];
                if (isValidCityCandidate(oneLevelUp) && isLikelyNeighborhood(cityCandidate)) {
                    return oneLevelUp;
                }
            }

            // Even if it looks like a neighborhood, it might be the city
            // (e.g., "Sharjah" can appear alone before country)
            return cityCandidate;
        }

        // Only 2 parts: "[City] - [Country]"
        if (parts.length === 2) {
            return parts[0];
        }
    }

    // No recognized country at the end — try treating last part as city
    // This handles: "[Street] - [District] - [City]"
    if (parts.length >= 3) {
        const lastSegment = parts[parts.length - 1];
        if (isValidCityCandidate(lastSegment) && !containsStreetIndicators(lastSegment)) {
            return lastSegment;
        }
    }

    return null;
}

// ============================================
// Strategy 2: Comma-Separated Addresses
// ============================================

/**
 * Standard comma-separated formats:
 *   "123 Main St, Springfield, IL 62704, United States"
 *   "45 Oxford Road, Manchester, United Kingdom"
 *   "10 Rue de Rivoli, Paris, France"
 */
function extractFromCommaSeparated(address) {
    const parts = address.split(',').map(s => s.trim()).filter(s => s.length > 0);

    if (parts.length < 2) return null;

    // Check if last part is a country
    const lastPart = parts[parts.length - 1];

    if (isLikelyCountry(lastPart)) {
        if (parts.length >= 3) {
            const beforeCountry = parts[parts.length - 2].trim();

            // Check if it's "State ZIP" pattern (e.g., "IL 62704")
            if (/^[A-Za-z]{1,3}\s+\d{4,6}$/.test(beforeCountry)) {
                // City is one more level up
                if (parts.length >= 4) {
                    return parts[parts.length - 3].trim();
                }
            }

            // Check if it's just a ZIP code
            if (/^\d{4,6}$/.test(beforeCountry)) {
                if (parts.length >= 4) {
                    return parts[parts.length - 3].trim();
                }
            }

            // Otherwise, the part before country is likely the city
            if (isValidCityCandidate(beforeCountry)) {
                return beforeCountry;
            }
        }

        // 2 parts: "City, Country"
        if (parts.length === 2 && isValidCityCandidate(parts[0])) {
            return parts[0];
        }
    }

    // No country detected — try second part as city
    // "Street Address, City, State" pattern
    if (parts.length >= 3) {
        const secondPart = parts[1].trim();
        if (isValidCityCandidate(secondPart) && !containsStreetIndicators(secondPart)) {
            return secondPart;
        }
    }

    // 2 parts, no country: "Street, City"
    if (parts.length === 2) {
        const secondPart = parts[1].trim();
        // Remove trailing ZIP code if present
        const withoutZip = secondPart.replace(/\s+\d{4,6}\s*$/, '').trim();
        if (isValidCityCandidate(withoutZip) && !containsStreetIndicators(withoutZip)) {
            return withoutZip;
        }
    }

    return null;
}

// ============================================
// Strategy 3: ZIP Code Pattern
// ============================================

/**
 * Addresses with postal/zip codes:
 *   "..., City 12345, ..."
 *   "..., 12345 City, ..." (European)
 */
function extractFromZipCodePattern(address) {
    // "City ZIPCODE" before a comma
    const cityBeforeZip = address.match(/,\s*([A-Za-z\u00C0-\u024F\u0600-\u06FF\s.'-]+?)\s+\d{4,6}\s*[,]/);
    if (cityBeforeZip) {
        const candidate = cityBeforeZip[1].trim();
        if (isValidCityCandidate(candidate)) {
            return candidate;
        }
    }

    // "ZIPCODE City" (European: "10115 Berlin")
    const zipBeforeCity = address.match(/,\s*\d{4,6}\s+([A-Za-z\u00C0-\u024F\s.'-]+?)\s*[,]/);
    if (zipBeforeCity) {
        const candidate = zipBeforeCity[1].trim();
        if (isValidCityCandidate(candidate)) {
            return candidate;
        }
    }

    // "City ZIPCODE" at end of address
    const cityZipEnd = address.match(/,\s*([A-Za-z\u00C0-\u024F\u0600-\u06FF\s.'-]+?)\s+\d{4,6}\s*$/);
    if (cityZipEnd) {
        const candidate = cityZipEnd[1].trim();
        if (isValidCityCandidate(candidate)) {
            return candidate;
        }
    }

    return null;
}

// ============================================
// Strategy 4: Generic Segment Analysis
// ============================================

/**
 * Last resort: analyze all segments (by comma, dash, or other separators)
 * and pick the most likely city candidate.
 */
function extractFromGenericSegments(address) {
    // Try splitting by both commas and dashes
    const allParts = address.split(/[,\-]/).map(s => s.trim()).filter(s => s.length > 0);

    if (allParts.length < 2) return null;

    // Score each segment for "city-likeness"
    let bestCandidate = null;
    let bestScore = -1;

    for (let i = allParts.length - 1; i >= 0; i--) {
        const segment = allParts[i];

        // Skip if it's a country
        if (isLikelyCountry(segment)) continue;

        const score = getCityScore(segment);
        if (score > bestScore) {
            bestScore = score;
            bestCandidate = segment;
        }
    }

    if (bestCandidate && bestScore >= 2) {
        return bestCandidate;
    }

    return null;
}

// ============================================
// Validation Helpers
// ============================================

/**
 * Check if a candidate string is a valid city name
 */
function isValidCityCandidate(text) {
    if (!text) return false;
    const trimmed = text.trim();

    // Too short or too long
    if (trimmed.length < 2 || trimmed.length > 60) return false;

    // Is just a postal code
    if (/^\d{4,6}$/.test(trimmed)) return false;

    // Is a pure state/province abbreviation (1-3 uppercase letters only)
    if (/^[A-Z]{1,3}$/.test(trimmed)) return false;

    // Starts with common building/unit indicators
    if (/^(Suite|Ste|Apt|Unit|Floor|Fl|Room|Rm|Bldg|Building|#|Office|Warehouse|Shop|Store)\b/i.test(trimmed)) return false;

    // Is a Plus Code (e.g., "466G+59")
    if (/^[A-Z0-9]{4,8}\+[A-Z0-9]{2,4}/i.test(trimmed)) return false;

    // Is primarily numeric with optional letter (e.g., "2", "4 13th", "S04")
    if (/^\d+[A-Za-z]?\s/.test(trimmed) && trimmed.length < 10) return false;

    return true;
}

/**
 * Check if the extraction result is valid (final check before returning)
 */
function isValidCityResult(text) {
    if (!text) return false;
    const trimmed = text.trim();

    // Reject if it's a known non-city string
    const rejectPatterns = [
        /^office/i, /^warehouse/i, /^shop\s/i, /^building/i,
        /^suite/i, /^floor/i, /^unit/i, /^room/i,
        /^near\b/i, /^behind\b/i, /^opposite\b/i, /^next\s+to/i,
        /^branch$/i, /^name$/i, /^regus$/i,
        /^\d+\s*(st|nd|rd|th)\s+(st|floor)/i,
        /^[A-Z0-9]{4,}\+/,  // Plus codes
        /^(RHDA|RHWA|JEZB)\d+/i  // Codes
    ];

    for (const pattern of rejectPatterns) {
        if (pattern.test(trimmed)) return false;
    }

    // Reject very long strings that are likely full addresses
    if (trimmed.length > 40) return false;

    // Reject if it contains too many numbers (likely an address, not a city)
    const digitCount = (trimmed.match(/\d/g) || []).length;
    const letterCount = (trimmed.match(/[A-Za-z\u0600-\u06FF]/g) || []).length;
    if (letterCount > 0 && digitCount > letterCount) return false;

    return true;
}

/**
 * Check if a segment looks like a neighborhood/district rather than a city
 * This is used as a soft indicator, not a hard rejection
 */
function isLikelyNeighborhood(text) {
    if (!text) return false;
    const lower = text.toLowerCase().trim();

    const neighborhoodPatterns = [
        /^al\s+\w+\s+(ind|industrial)/i,  // "Al Qusais Ind. First"
        /\b(ind|industrial)\b/i,
        /\b(first|second|third|fourth|1st|2nd|3rd|4th)\s*$/i,
        /\bdeira\b/i,
        /\bkarama\b/i,
        /\bbur\s/i,
        /\bjebel\s+ali\b/i,
        /\binvestment\s+park/i,
        /\bindustrial\s+(area|city|zone)/i,
        /\bfree\s+zone/i,
        /\bcommunity\b/i,
        /\bvillage\b/i,
        /\bcomplex\b/i
    ];

    for (const pattern of neighborhoodPatterns) {
        if (pattern.test(text)) return true;
    }

    return false;
}

/**
 * Check if text contains street/building indicators
 */
function containsStreetIndicators(text) {
    if (!text) return false;
    const lower = text.toLowerCase().trim();

    // Starts with a number (house/building number)
    if (/^\d+[\s,]/.test(text)) return true;

    const indicators = [
        'street', ' st ', ' st.', 'road', ' rd ', ' rd.',
        'avenue', ' ave ', ' ave.', 'boulevard', 'blvd',
        'highway', ' hwy', 'lane', ' ln ',
        'warehouse', 'office', 'building', 'bldg',
        'suite', 'floor', 'shop', 'store',
        'tower', 'complex', 'center', 'centre',
        'شارع', 'طريق',
        'strasse', 'straße', 'str.', 'rue ', 'via ',
        'calle ', 'avenida', 'rua '
    ];

    for (const ind of indicators) {
        if (lower.includes(ind)) return true;
    }

    return false;
}

/**
 * Score a segment for how likely it is to be a city name
 * Higher score = more likely to be a city
 */
function getCityScore(text) {
    if (!text) return -1;
    const trimmed = text.trim();
    let score = 0;

    // Valid candidate check
    if (!isValidCityCandidate(trimmed)) return -1;

    // Bonus: reasonable length for a city name
    if (trimmed.length >= 3 && trimmed.length <= 25) score += 2;

    // Bonus: starts with a capital letter
    if (/^[A-Z\u0600-\u06FF]/.test(trimmed)) score += 1;

    // Bonus: single or two words (most cities)
    const wordCount = trimmed.split(/\s+/).length;
    if (wordCount <= 3) score += 1;

    // Penalty: contains numbers
    if (/\d/.test(trimmed)) score -= 2;

    // Penalty: contains street indicators
    if (containsStreetIndicators(trimmed)) score -= 3;

    // Penalty: very long
    if (trimmed.length > 30) score -= 2;

    // Penalty: looks like a neighborhood
    if (isLikelyNeighborhood(trimmed)) score -= 1;

    return score;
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
        'bangladesh', 'sri lanka', 'nepal', 'myanmar',
        'saudi arabia', 'ksa', 'kingdom of saudi arabia',
        'united arab emirates', 'uae',
        'qatar', 'kuwait', 'bahrain', 'oman', 'jordan', 'iraq', 'iran',
        'egypt', 'morocco', 'algeria', 'tunisia', 'libya', 'sudan',
        'south africa', 'nigeria', 'kenya', 'ghana', 'ethiopia', 'tanzania',
        'brazil', 'brasil', 'mexico', 'méxico', 'argentina', 'colombia',
        'chile', 'peru', 'venezuela', 'ecuador',
        'israel', 'lebanon', 'syria', 'palestine', 'yemen',
        'new zealand', 'fiji',
        'cyprus', 'malta', 'luxembourg', 'iceland',
        'georgia', 'armenia', 'azerbaijan',
        'uzbekistan', 'kazakhstan', 'turkmenistan',
        'cambodia', 'laos',
        // Arabic names
        'السعودية', 'المملكة العربية السعودية',
        'الإمارات', 'الامارات', 'الإمارات العربية المتحدة',
        'مصر', 'جمهورية مصر العربية',
        'الأردن', 'الاردن', 'العراق', 'الكويت',
        'قطر', 'البحرين', 'عمان', 'سلطنة عمان',
        'المغرب', 'الجزائر', 'تونس', 'ليبيا', 'السودان',
        'لبنان', 'سوريا', 'فلسطين', 'اليمن',
        'تركيا',
        // French names
        'états-unis', 'royaume-uni', 'allemagne', 'espagne', 'italie',
        'pays-bas', 'suède', 'norvège', 'danemark',
        // Common with "the"
        'the bahamas', 'the philippines'
    ];

    return countries.includes(lower);
}

// ============================================
// Cleaning & Normalization
// ============================================

/**
 * Clean and normalize a city name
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
    // But only if it's clearly a 2-letter code after a space
    cleaned = cleaned.replace(/\s+[A-Z]{2}$/, '');

    // Remove common suffixes that shouldn't be part of city name
    cleaned = cleaned.replace(/\s*-\s*UAE$/i, '');
    cleaned = cleaned.replace(/\s*-\s*KSA$/i, '');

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

    // If already properly cased (has mix of upper/lower), don't modify
    // This preserves names like "Al Ain", "Abu Dhabi" that are already correct
    if (/[A-Z]/.test(text) && /[a-z]/.test(text)) return text;

    // Common lowercase prepositions/articles in city names
    const lowercaseWords = [
        'de', 'del', 'di', 'da', 'das', 'dos', 'du', 'des',
        'la', 'le', 'les', 'el', 'al',
        'van', 'von', 'den', 'der', 'het',
        'of', 'the', 'and', 'en', 'et',
        'sur', 'upon', 'on', 'in'
    ];

    return text.split(/(\s+)/).map((word, index) => {
        if (/^\s+$/.test(word)) return word;

        // Always capitalize first word
        if (index === 0) {
            return word.charAt(0).toUpperCase() + word.slice(1);
        }

        // Keep prepositions lowercase
        if (lowercaseWords.includes(word.toLowerCase())) {
            return word.toLowerCase();
        }

        // Handle hyphenated words
        if (word.includes('-')) {
            return word.split('-').map(part =>
                part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
            ).join('-');
        }

        return word.charAt(0).toUpperCase() + word.slice(1);
    }).join('');
}
