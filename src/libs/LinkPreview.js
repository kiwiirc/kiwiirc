'kiwi public';

/** @module */

/**
 * Parses a URL, accepting only http(s). Relative URLs are resolved when a base is given
 * @param {string} str The URL to parse
 * @param {string} [base] An absolute URL to resolve against
 * @returns {URL|null} null if the URL is invalid or uses another protocol
 */
export function parseHttpUrl(str, base) {
    if (!str || typeof str !== 'string') {
        return null;
    }

    try {
        const url = base ? new URL(str, base) : new URL(str);
        return ['http:', 'https:'].includes(url.protocol) ? url : null;
    } catch (err) {
        return null;
    }
}

/**
 * Picks what to show on a preview card. Open Graph tags are preferred, then Twitter Card tags,
 * then the plain page title and description. All input is untrusted; returned strings are plain
 * text and must not be rendered as HTML
 * @param {Object} response Page metadata, { url, title, meta: { 'og:title': '', ... } }
 * @returns {Object|null} { title, description, siteName, host, image }, null if there is no title
 */
export function resolveCard(response) {
    const { url, title, meta } = response || {};
    const tags = meta || {};
    const clean = (val) => (typeof val === 'string' ? val.replace(/\s+/g, ' ').trim() : '');
    const firstOf = (...vals) => vals.map(clean).find(Boolean) || '';

    const cardTitle = firstOf(tags['og:title'], tags['twitter:title'], title);
    if (!cardTitle) {
        return null;
    }

    const pageUrl = parseHttpUrl(url);
    // Pages choose their own site name, so the real host is always made available
    const host = pageUrl ? pageUrl.host : '';
    const siteName = firstOf(tags['og:site_name']);
    const bareName = (name) => name.toLowerCase().replace(/^www\./, '');

    const image = [
        tags['og:image'],
        tags['og:image:url'],
        tags['og:image:secure_url'],
        tags['twitter:image'],
        tags['twitter:image:src'],
    ].map((src) => parseHttpUrl(clean(src), pageUrl && pageUrl.href)).find(Boolean);

    return {
        title: cardTitle,
        description: firstOf(
            tags['og:description'],
            tags['twitter:description'],
            tags.description
        ),
        // Some pages use their host as the site name, which would only repeat it
        siteName: bareName(siteName) === bareName(host) ? '' : siteName,
        host,
        image: image ? image.href : '',
    };
}
