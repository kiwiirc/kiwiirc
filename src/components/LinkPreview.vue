<template>
    <div class="kiwi-linkpreview" @click.stop>
        <div v-if="card" class="kiwi-linkpreview-card">
            <a
                v-if="card.image && !imageFailed"
                :href="card.image"
                :aria-label="$t('preview')"
                target="_blank"
                rel="noopener noreferrer"
                class="kiwi-linkpreview-image"
            >
                <img
                    :src="card.image"
                    alt=""
                    referrerpolicy="no-referrer"
                    @error="imageFailed = true"
                >
            </a>
            <a
                :href="linkUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="kiwi-linkpreview-body"
            >
                <span class="kiwi-linkpreview-title" dir="auto">{{ card.title }}</span>
                <span
                    v-if="card.description"
                    class="kiwi-linkpreview-description"
                    dir="auto"
                >{{ card.description }}</span>
                <span class="kiwi-linkpreview-site">
                    <span class="kiwi-linkpreview-host">{{ card.host }}</span>
                    <bdi
                        v-if="card.siteName"
                        class="kiwi-linkpreview-sitename"
                    >{{ card.siteName }}</bdi>
                </span>
            </a>
        </div>
        <span v-else-if="isLoading">{{ $t('media_loading', { url }) }}</span>
        <a
            v-else-if="linkUrl"
            :href="linkUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="u-link"
        >{{ url }}</a>
        <span v-else>{{ url }}</span>
    </div>
</template>

<script>
'kiwi public';

import { fetchDirect } from '@/libs/DirectPreview';
import { parseHttpUrl, resolveCard } from '@/libs/LinkPreview';

const REQUEST_TIMEOUT = 5000;

export default {
    props: ['url', 'showPin', 'iframeSandboxOptions'],
    data() {
        return {
            card: null,
            imageFailed: false,
            isLoading: false,
        };
    },
    computed: {
        linkUrl() {
            const url = parseHttpUrl(this.url);
            return url ? url.href : '';
        },
    },
    watch: {
        url() {
            this.loadCard();
        },
    },
    created() {
        this.loadCard();
    },
    beforeDestroy() {
        this.cancelRequest();
    },
    methods: {
        async loadCard() {
            this.cancelRequest();
            this.card = null;
            this.imageFailed = false;
            this.isLoading = true;

            // Identifies this request. It is replaced if the url changes before we get a response
            const request = new AbortController();
            this.request = request;
            this.requestTimer = setTimeout(() => request.abort(), REQUEST_TIMEOUT);

            // showPin is true when its an inline embed. Those stay hidden until there is a card
            if (!this.showPin) {
                // The media viewer is not ready to be resized until it has mounted
                this.$nextTick(() => this.request === request && this.resizeViewer());
            }

            const card = await this.fetchCard(request.signal);
            if (this.request !== request) {
                return;
            }

            this.cancelRequest();
            this.card = card;
            this.isLoading = false;

            if (!card) {
                this.$emit('noCard', this.url);
                if (this.showPin) {
                    return;
                }
            }

            this.resizeViewer();
        },
        async fetchCard(signal) {
            try {
                return resolveCard(await fetchDirect(this.url, signal));
            } catch (err) {
                // Network error, timeout or an invalid response
                return null;
            }
        },
        cancelRequest() {
            clearTimeout(this.requestTimer);
            if (this.request) {
                this.request.abort();
                this.request = null;
            }
        },
        resizeViewer() {
            this.$emit('setHeight', 'auto');
            if (!this.showPin) {
                // This is main media view set a relative max height
                this.$emit('setMaxHeight', '54%');
            }
        },
    },
};
</script>

<style>
.kiwi-linkpreview {
    box-sizing: border-box;
    padding: 4px 0;
}

.kiwi-main-mediaviewer .kiwi-linkpreview {
    padding: 10px;
    overflow-wrap: anywhere;
}

.kiwi-linkpreview-card {
    display: flex;
    box-sizing: border-box;
    max-width: 600px;
    overflow: hidden;
    border: 1px solid var(--brand-input-border);
    border-left: 3px solid var(--brand-primary);
    border-radius: 5px;
    background: var(--brand-default-bg);
    line-height: 1.4;
}

.kiwi-linkpreview-image {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    max-width: 40%;
}

/* Shows the whole image, whatever its shape */
.kiwi-linkpreview-image img {
    max-width: 100%;
    height: 100px;
    object-fit: contain;
}

.kiwi-linkpreview-body {
    flex: 1 1 auto;
    min-width: 0;
    padding: 8px 10px;
    color: var(--brand-default-fg);
    text-decoration: none;
}

.kiwi-linkpreview-title,
.kiwi-linkpreview-description,
.kiwi-linkpreview-site {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
}

.kiwi-linkpreview-title,
.kiwi-linkpreview-site {
    white-space: nowrap;
}

.kiwi-linkpreview-title {
    font-weight: bold;
}

.kiwi-linkpreview-body:hover .kiwi-linkpreview-title {
    text-decoration: underline;
}

.kiwi-linkpreview-description {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow-wrap: anywhere;
}

.kiwi-linkpreview-site {
    font-size: 0.85em;
    opacity: 0.8;
}

.kiwi-linkpreview-sitename::before {
    content: '\00b7';
    margin: 0 4px;
}

@media screen and (max-width: 769px) {
    /* The media viewer controls are always visible on small screens */
    .kiwi-linkpreview-title {
        margin-right: 75px;
    }
}
</style>
