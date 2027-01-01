import Vue from 'vue';
import MediaViewer from '@/components/MediaViewer';

describe('MediaViewer.vue', () => {
    let settings;
    let vm;
    let preview;
    let closed;

    const component = {
        extends: MediaViewer,
        components: {
            LinkPreview: {
                props: ['url'],
                created() {
                    preview = this;
                },
                render: (h) => h('i', { class: 'direct' }),
            },
            UrlEmbed: {
                props: ['url'],
                render: (h) => h('i', { class: 'embedly' }),
            },
        },
        computed: {
            $state: () => ({ setting: (name) => settings[name], $emit: () => {} }),
        },
    };
    const mount = (showPin) => {
        closed = 0;
        vm = new Vue({
            data: { url: 'https://example.com/1' },
            render(h) {
                return h(component, {
                    props: { url: this.url, showPin },
                    on: { close: () => closed++ },
                });
            },
        }).$mount();
    };
    const shown = () => vm.$el.querySelector('.kiwi-mediaviewer-content > i').className;

    beforeEach(() => {
        settings = { 'linkPreview.direct': true, 'linkPreview.embedlyFallback': true };
    });
    afterEach(() => vm.$destroy());

    it('should use embedly only for links without a card', async() => {
        mount(true);
        expect(shown()).toEqual('direct');
        preview.$emit('noCard', 'https://example.com/1');
        await vm.$nextTick();
        expect(shown()).toEqual('embedly');
        expect(closed).toEqual(0);

        vm.url = 'https://example.com/2';
        await vm.$nextTick();
        expect(shown()).toEqual('direct');
    });

    it('should ignore a late result for the previous link', async() => {
        mount(true);
        vm.url = 'https://example.com/2';
        await vm.$nextTick();
        preview.$emit('noCard', 'https://example.com/1');
        await vm.$nextTick();
        expect(shown()).toEqual('direct');
    });

    it('should close only inline embeds without the fallback', async() => {
        settings['linkPreview.embedlyFallback'] = false;
        mount(true);
        preview.$emit('noCard', 'https://example.com/1');
        await vm.$nextTick();
        expect(shown()).toEqual('direct');
        expect(closed).toEqual(1);
        vm.$destroy();

        mount(false);
        preview.$emit('noCard', 'https://example.com/1');
        await vm.$nextTick();
        expect(shown()).toEqual('direct');
        expect(closed).toEqual(0);
    });

    it('should always use embedly when direct previews are off', () => {
        settings['linkPreview.direct'] = false;
        mount(true);
        expect(shown()).toEqual('embedly');
    });
});
