'kiwi public';

/** @module */

import { parseHttpUrl } from '@/libs/LinkPreview';

const MAX_PAGE_BYTES = 1024 * 1024;

// Sites whose pages can't be read from a browser, but which have a public API that can be.
// request() returns the API URL for a page, or a falsy value for pages it does not cover.
// read() converts the API's response to { title, meta }
const oembed = (endpoint) => ({
    request: (url) => endpoint + encodeURIComponent(url.href),
    read: (data) => ({
        title: data.title,
        meta: {
            'og:description': data.description || data.author_name,
            'og:site_name': data.provider_name,
            'og:image': data.thumbnail_url,
        },
    }),
});

const sites = [
    {
        host: /^((www|m|music)\.)?youtube\.com$|^youtu\.be$/,
        path: /^\/(watch|shorts\/|live\/|playlist|[\w-]{11}$)/,
        ...oembed('https://www.youtube.com/oembed?format=json&url='),
    },
    {
        host: /^(www\.)?vimeo\.com$/,
        path: /^\/\d+/,
        ...oembed('https://vimeo.com/api/oembed.json?url='),
    },
    {
        host: /^open\.spotify\.com$/,
        path: /^\/./,
        ...oembed('https://open.spotify.com/oembed?url='),
    },
    {
        host: /^[\w-]+\.(m\.)?wikipedia\.org$/,
        path: /^\/wiki\/./,
        request: (url) => 'https://' + url.hostname.replace('.m.', '.') +
            '/api/rest_v1/page/summary/' +
            encodeURIComponent(safeDecode(url.pathname.replace('/wiki/', ''))),
        read: (data) => ({
            title: data.title,
            meta: {
                'og:description': data.extract,
                'og:site_name': 'Wikipedia',
                'og:image': data.thumbnail && data.thumbnail.source,
            },
        }),
    },
    {
        host: /^(www\.)?github\.com$/,
        path: /^\/[\w.-]+\/[\w.-]+(\/(issues|pull)\/\d+)?\/?$/,
        request: (url) => 'https://api.github.com/repos' +
            url.pathname.replace('/pull/', '/issues/').replace(/\/$/, ''),
        read: (data) => ({
            title: data.full_name || `${data.title} #${data.number}`,
            meta: {
                'og:description': data.full_name ? data.description : data.body,
                'og:site_name': 'GitHub',
                'og:image': (data.owner || data.user || {}).avatar_url,
            },
        }),
    },
];

/**
 * Gets a page's metadata, for use with resolveCard(). Many sites do not let other sites' scripts
 * read their pages, in which case this rejects
 * @param {string} pageUrl The page to be previewed
 * @param {AbortSignal} signal Cancels the requests
 * @returns {Promise<Object|null>} { url, title, meta }, null if the page can't be previewed
 */
export async function fetchDirect(pageUrl, signal) {
    const url = parseHttpUrl(pageUrl);
    if (!url || !isPublicHost(url.hostname) || url.username || url.password) {
        return null;
    }
    url.hash = '';

    const options = { signal, credentials: 'omit', referrerPolicy: 'no-referrer' };

    const site = sites.find((s) => s.host.test(url.hostname) && s.path.test(url.pathname));
    if (site) {
        const response = await fetch(site.request(url), options);
        return response.ok ? { url: url.href, ...site.read(await response.json()) } : null;
    }

    if (window.location.protocol === 'https:') {
        // Browsers refuse http requests from https pages. Most sites support both
        url.protocol = 'https:';
    }
    // A redirect could lead to the reader's own network, and can't be checked before it is followed
    const response = await fetch(url.href, { ...options, redirect: 'error' });
    const type = response.headers.get('Content-Type') || '';
    if (!response.ok || !/^(text\/html|application\/xhtml\+xml)\b/i.test(type)) {
        response.body && response.body.cancel();
        return null;
    }

    const finalUrl = response.url || url.href;
    return { url: finalUrl, ...parsePage(await readHead(response, type), finalUrl) };
}

/**
 * Extracts the title and meta tags from a page. Scripts are not run and nothing is loaded
 * @param {string} html The HTML source
 * @param {string} pageUrl The page's URL, for resolving images
 * @returns {Object} { title, meta }
 */
export function parsePage(html, pageUrl) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const meta = {};
    doc.querySelectorAll('meta[content]').forEach((el) => {
        const name = (el.getAttribute('property') || el.getAttribute('name') || '').toLowerCase();
        const content = el.getAttribute('content').trim();
        if (!content || meta[name] || !/^(og:|twitter:|description$)/.test(name)) {
            return;
        }
        if (name.includes('image')) {
            const image = parseHttpUrl(content, pageUrl);
            if (!image || !isPublicHost(image.hostname)) {
                return;
            }
        }
        meta[name] = content;
    });
    return { title: doc.title, meta };
}

/**
 * Stops messages from making readers' browsers send requests to their own network
 * @param {string} hostname The hostname of a parsed URL
 * @returns {boolean} false for IP addresses and local names
 */
export function isPublicHost(hostname) {
    const host = hostname.replace(/\.+$/, '');
    return host.includes('.') &&
        !/^[\d.]+$/.test(host) &&
        !/\.(localhost|local|internal|lan|home\.arpa)$/.test(host);
}

// Reads no further than the end of the head, up to a limit
async function readHead(response, type) {
    const reader = response.body.getReader();
    let charset = (/charset\s*=\s*["']?([\w-]+)/i.exec(type) || [])[1];
    let decoder = null;
    let html = '';
    let bytes = 0;

    while (bytes < MAX_PAGE_BYTES && !/<\/head\s*>|<body[\s>]/i.test(html)) {
        // eslint-disable-next-line no-await-in-loop
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        if (!decoder) {
            const start = new TextDecoder('latin1').decode(value.subarray(0, 1024));
            charset = charset || (/<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(start) || [])[1];
            decoder = createDecoder(charset);
        }
        bytes += value.length;
        html += decoder.decode(value, { stream: true });
    }

    reader.cancel().catch(() => {});
    return html;
}

function createDecoder(charset) {
    try {
        return new TextDecoder(charset || 'utf-8');
    } catch (err) {
        return new TextDecoder('utf-8');
    }
}

function safeDecode(str) {
    try {
        return decodeURIComponent(str);
    } catch (err) {
        return str;
    }
}
