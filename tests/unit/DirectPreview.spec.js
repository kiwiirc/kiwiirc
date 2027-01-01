import { TextDecoder, TextEncoder } from 'util';
import { fetchDirect, isPublicHost, parsePage } from '@/libs/DirectPreview';
import { resolveCard } from '@/libs/LinkPreview';

describe('DirectPreview.js', () => {
    const pageUrl = 'https://example.com/post';
    const signal = new AbortController().signal;
    let cancelled;

    const jsonResponse = (data) => ({ ok: true, json: async() => data });
    const pageResponse = (chunks, type = 'text/html; charset=utf-8', url = pageUrl) => {
        const parts = chunks.map((c) => (typeof c === 'string' ? new TextEncoder().encode(c) : c));
        return {
            ok: true,
            url,
            headers: { get: () => type },
            body: {
                cancel: () => {},
                getReader: () => ({
                    read: async() => (parts.length ?
                        { done: false, value: parts.shift() } :
                        { done: true }),
                    cancel: async() => {
                        cancelled = parts.length;
                    },
                }),
            },
        };
    };
    const cardFor = async(url, response) => {
        global.fetch = jest.fn(async() => response);
        return resolveCard(await fetchDirect(url, signal));
    };

    beforeEach(() => {
        global.TextDecoder = TextDecoder;
        cancelled = null;
    });
    afterEach(() => {
        delete global.TextDecoder;
        delete global.fetch;
    });

    it('should read pages without sending credentials, a referrer or the fragment, or following redirects', async() => {
        const card = await cardFor(`${pageUrl}#secret`, pageResponse([
            '<head><title>A &amp; B</title><meta property="og:image" content="/a.p',
            'ng"><meta name="description" content="About"></head>',
            '<body>never read',
        ]));
        expect(card).toEqual({
            title: 'A & B',
            description: 'About',
            siteName: '',
            host: 'example.com',
            image: 'https://example.com/a.png',
        });
        expect(global.fetch).toHaveBeenCalledWith(pageUrl, {
            signal,
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            redirect: 'error',
        });
        expect(cancelled).toEqual(1);
    });

    it('should resolve images against the final url', async() => {
        const html = '<title>a</title><meta property="og:image" content="/a.png">';
        const card = await cardFor(pageUrl, pageResponse([html], 'text/html', 'https://example.org/'));
        expect(card.host).toEqual('example.org');
        expect(card.image).toEqual('https://example.org/a.png');
    });

    it('should decode other character sets', async() => {
        const bytes = new Uint8Array([...'<meta charset="windows-1252"><title>caf'].map((c) => c.charCodeAt(0)).concat(0xe9));
        expect((await cardFor(pageUrl, pageResponse([bytes], 'text/html'))).title).toEqual('café');
        expect((await cardFor(pageUrl, pageResponse(['<title>é</title>'], 'text/html; charset=what'))).title)
            .toEqual('é');
    });

    it('should give no card for errors and other types of file', async() => {
        expect(await cardFor(pageUrl, { ...pageResponse(['<title>a']), ok: false })).toBeNull();
        expect(await cardFor(pageUrl, pageResponse(['<title>a'], 'image/png'))).toBeNull();
    });

    const siteTests = [
        ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1',
            'https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ%26t%3D1'],
        ['https://youtu.be/dQw4w9WgXcQ',
            'https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fyoutu.be%2FdQw4w9WgXcQ'],
        ['https://vimeo.com/76979871',
            'https://vimeo.com/api/oembed.json?url=https%3A%2F%2Fvimeo.com%2F76979871'],
        ['https://en.wikipedia.org/wiki/AC/DC',
            'https://en.wikipedia.org/api/rest_v1/page/summary/AC%2FDC'],
        ['https://de.m.wikipedia.org/wiki/Stra%C3%9Fe#Abschnitt',
            'https://de.wikipedia.org/api/rest_v1/page/summary/Stra%C3%9Fe'],
        ['https://github.com/kiwiirc/kiwiirc/',
            'https://api.github.com/repos/kiwiirc/kiwiirc'],
        ['https://github.com/kiwiirc/kiwiirc/pull/1960',
            'https://api.github.com/repos/kiwiirc/kiwiirc/issues/1960'],
        // Not covered by the API
        ['https://github.com/features', 'https://github.com/features'],
        ['https://notyoutube.com/watch?v=dQw4w9WgXcQ', 'https://notyoutube.com/watch?v=dQw4w9WgXcQ'],
    ];
    siteTests.forEach(([url, expected]) => {
        it(`should request ${expected} for ${url}`, async() => {
            await cardFor(url, { ...pageResponse([]), json: async() => ({}) });
            expect(global.fetch.mock.calls[0][0]).toEqual(expected);
        });
    });

    it('should build cards from each kind of api', async() => {
        expect(await cardFor('https://youtu.be/dQw4w9WgXcQ', jsonResponse({
            title: 'Video', author_name: 'Author', provider_name: 'YouTube', thumbnail_url: 'https://i.example/a.jpg',
        }))).toEqual({
            title: 'Video', description: 'Author', siteName: 'YouTube', host: 'youtu.be', image: 'https://i.example/a.jpg',
        });
        expect(await cardFor('https://en.wikipedia.org/wiki/IRC', jsonResponse({
            title: 'IRC', extract: 'A chat system',
        }))).toMatchObject({ title: 'IRC', description: 'A chat system', image: '' });
        expect(await cardFor('https://github.com/a/b', jsonResponse({
            full_name: 'a/b', description: 'Repo', owner: { avatar_url: 'https://i.example/b.png' },
        }))).toMatchObject({ title: 'a/b', description: 'Repo', image: 'https://i.example/b.png' });
        expect(await cardFor('https://github.com/a/b/issues/3', jsonResponse({
            title: 'Bug', number: 3, body: 'Details', user: null,
        }))).toMatchObject({ title: 'Bug #3', description: 'Details' });
        expect(await cardFor('https://github.com/a/b', { ok: false })).toBeNull();
    });

    it('should not contact the local network', async() => {
        const urls = [
            'http://192.168.1.1/', 'http://127.1/', 'http://[::1]/', 'http://[::ffff:10.0.0.1]/',
            'http://localhost/', 'http://router/', 'http://nas.local/', 'http://localhost./',
            'https://user:pass@example.com/', 'irc://example.com/',
        ];
        for (let i = 0; i < urls.length; i++) {
            // eslint-disable-next-line no-await-in-loop
            expect(await cardFor(urls[i], pageResponse(['<title>a']))).toBeNull();
            expect(global.fetch).not.toHaveBeenCalled();
        }
        expect(isPublicHost('10.example.com')).toEqual(true);
    });

    it('should leave out unsafe images and keep the first of each tag', () => {
        const image = (src) => `<meta property="og:image" content="${src}">`;
        const html = image('http://192.168.1.1/a') + image('data:,') + image('/ok.png') +
            image('/later.png') + '<meta name="twitter:title" content=""><meta name="other" content="a">';
        expect(parsePage(html, pageUrl)).toEqual({ title: '', meta: { 'og:image': '/ok.png' } });
    });

    it('should not run anything in the page', () => {
        window.ran = false;
        parsePage('<script>window.ran = true</script><img src=x onerror="window.ran = true">', pageUrl);
        expect(window.ran).toEqual(false);
    });
});
