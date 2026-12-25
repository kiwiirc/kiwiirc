<template>
    <form class="u-form kiwi-channelfilterlist" @submit.prevent="">
        <div v-if="areWeAnOp" class="kiwi-filterlist-add u-form">
            <input
                v-model="filterMask"
                type="text"
                class="u-input"
                placeholder="*mot*"
                @keydown="filterKeyDown"
            >
            <a class="u-button u-button-secondary" @click="addFilter()">
                {{ $t('filters_add') }}
            </a>
        </div>

        <a
            class="kiwi-filterlist-refresh"
            :class="{ 'u-link': !is_refreshing && !clickUpdateTimeout }"
            @click="clickUpdateFilterlist"
        >
            {{ $t('filters_refresh') }}
        </a>

        <div v-if="filterList.length > 0" class="kiwi-filterlist-filter">
            <div class="kiwi-filterlist-count">
                {{ $t('filters_count', { count: sortedFilterList.length }) }}
            </div>
            <div class="kiwi-filterlist-filter-input">
                <input
                    v-model="filterQuery"
                    type="text"
                    class="u-input"
                    :placeholder="$t('filter_filters')"
                    autocomplete="off"
                    spellcheck="false"
                >
            </div>
        </div>

        <div
            v-if="filterList.length > 0"
            :class="{ 'kiwi-sidebar-settings-access-restricted': !areWeAnOp }"
            class="kiwi-sidebar-settings-access-table"
        >
            <div class="kiwi-sidebar-settings-access-table-header">
                <button
                    type="button"
                    class="kiwi-filterlist-sort"
                    :aria-sort="ariaSort('user')"
                    @click="setSort('user')"
                >
                    {{ $t('filters_mask') }}
                    <i
                        v-if="sortKey === 'user'"
                        :class="sortDir === 'asc' ? 'fa fa-caret-up' : 'fa fa-caret-down'"
                        aria-hidden="true"
                    />
                </button>
            </div>
            <div class="kiwi-sidebar-settings-access-table-header">
                <button
                    type="button"
                    class="kiwi-filterlist-sort"
                    :aria-sort="ariaSort('by')"
                    @click="setSort('by')"
                >
                    {{ $t('filters_by') }}
                    <i
                        v-if="sortKey === 'by'"
                        :class="sortDir === 'asc' ? 'fa fa-caret-up' : 'fa fa-caret-down'"
                        aria-hidden="true"
                    />
                </button>
            </div>
            <div class="kiwi-sidebar-settings-access-table-header">
                <button
                    type="button"
                    class="kiwi-filterlist-sort"
                    :aria-sort="ariaSort('date')"
                    @click="setSort('date')"
                >
                    {{ $t('filters_date') }}
                    <i
                        v-if="sortKey === 'date'"
                        :class="sortDir === 'asc' ? 'fa fa-caret-up' : 'fa fa-caret-down'"
                        aria-hidden="true"
                    />
                </button>
            </div>
            <div v-if="areWeAnOp" class="kiwi-sidebar-settings-access-table-header" />

            <template v-for="entry in sortedFilterList">
                <div
                    :key="`mask${entry.filter}`"
                    class="kiwi-sidebar-settings-access-mask"
                >
                    {{ entry.filter }}
                </div>
                <div
                    :key="`who${entry.filter}`"
                    class="kiwi-sidebar-settings-access-who"
                >
                    {{ entry.filter_by }}
                </div>
                <div
                    :key="`when${entry.filter}`"
                    class="kiwi-sidebar-settings-access-when"
                    :title="entry.filter_at
                        ? (new Date(entry.filter_at * 1000)).toLocaleString()
                        : ''"
                >
                    {{
                        entry.filter_at
                            ? (new Date(entry.filter_at * 1000)).toLocaleDateString()
                            : ''
                    }}
                </div>
                <div
                    v-if="areWeAnOp"
                    :key="`actions${entry.filter}`"
                    class="kiwi-sidebar-settings-access-actions"
                >
                    <i
                        class="fa fa-trash"
                        aria-hidden="true"
                        @click="removeFilter(entry.filter)"
                    />
                </div>
            </template>
        </div>
        <div v-else-if="is_refreshing">
            {{ $t('filters_refreshing') }}
        </div>
        <div v-else>
            {{ $t('filters_nobody') }}
        </div>
    </form>
</template>

<script>
'kiwi public';

import * as Misc from '@/helpers/Misc';

export default {
    props: ['buffer'],
    data() {
        return {
            filterMask: '',
            filterList: [],
            is_refreshing: false,
            clickUpdateTimeout: 0,
            filterQuery: '',
            sortKey: 'date',
            sortDir: 'desc',
        };
    },
    computed: {
        areWeAnOp() {
            return this.buffer.isUserAnOp(this.buffer.getNetwork().nick);
        },
        filteredList() {
            const query = this.filterQuery;
            if (!query) {
                return this.filterList;
            }
            return this.filterList.filter((entry) => (
                (entry.filter || '').indexOf(query) !== -1
            ));
        },
        sortedFilterList() {
            const direction = this.sortDir === 'asc' ? 1 : -1;
            const key = this.sortKey;

            return this.filteredList.slice().sort((a, b) => {
                let result = 0;
                if (key === 'date') {
                    result = (a.filter_at || 0) - (b.filter_at || 0);
                } else if (key === 'by') {
                    result = Misc.strCompare(a.filter_by || '', b.filter_by || '');
                } else {
                    result = Misc.strCompare(a.filter || '', b.filter || '');
                }
                if (result === 0) {
                    result = Misc.strCompare(a.filter || '', b.filter || '');
                }
                return result * direction;
            });
        },
    },
    watch: {
        buffer() {
            this.filterList = [];
            this.is_refreshing = false;
            this.clickUpdateTimeout = 0;
            this.filterQuery = '';
            this.sortKey = 'date';
            this.sortDir = 'desc';
            this.updateFilterlist();
        },
    },
    created() {
        this.listen(this.$state, 'irc.mode', (event, network) => {
            if (network !== this.buffer.getNetwork()) {
                return;
            }
            if (!network.ircClient.caseCompare(event.target, this.buffer.name)) {
                return;
            }

            event.modes.forEach((change) => {
                if (change.mode.length !== 2 || change.mode[1] !== 'g') {
                    return;
                }

                if (change.mode[0] === '+') {
                    this.filterList.push({
                        filter: change.param,
                        filter_at: Math.floor(event.time / 1000),
                        filter_by: event.nick,
                        channel: event.target,
                    });
                } else if (change.mode[0] === '-') {
                    this.filterList = this.filterList.filter((entry) => (
                        entry.filter !== change.param
                    ));
                }
            });
        });

        this.updateFilterlist();
    },
    methods: {
        ariaSort(key) {
            if (this.sortKey !== key) {
                return 'none';
            }
            return this.sortDir === 'asc' ? 'ascending' : 'descending';
        },
        setSort(key) {
            if (this.sortKey === key) {
                this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
                return;
            }
            this.sortKey = key;
            this.sortDir = key === 'date' ? 'desc' : 'asc';
        },
        clickUpdateFilterlist() {
            if (this.clickUpdateTimeout) {
                return;
            }
            this.clickUpdateTimeout = setTimeout(() => {
                this.clickUpdateTimeout = 0;
            }, 4000);
            this.updateFilterlist();
        },
        updateFilterlist() {
            if (this.is_refreshing || this.buffer.getNetwork().state !== 'connected') {
                return;
            }

            const channelName = this.buffer.name;
            const network = this.buffer.getNetwork();
            this.is_refreshing = true;

            network.ircClient.filterList(channelName, (event) => {
                const currentNetwork = this.buffer.getNetwork();
                const bufferMatches = currentNetwork.ircClient
                    .caseCompare(this.buffer.name, event.channel);
                if (!bufferMatches || network !== currentNetwork) {
                    return;
                }
                this.filterList = event.filters;
                this.is_refreshing = false;
            });
        },
        addFilter() {
            const mask = this.filterMask.trim();
            if (!mask) {
                return;
            }
            this.buffer.getNetwork().ircClient.addFilter(this.buffer.name, mask);
            this.filterMask = '';
        },
        removeFilter(mask) {
            this.buffer.getNetwork().ircClient.removeFilter(this.buffer.name, mask);
        },
        filterKeyDown(event) {
            if (event.key === 'Enter') {
                event.preventDefault();
                this.addFilter();
            }
        },
    },
};
</script>

<style lang="less">
.kiwi-channelfilterlist {
    display: flex;
    flex-direction: column;
    row-gap: 10px;
    margin: 10px 0;
}

.kiwi-filterlist-refresh:not(.u-link) {
    cursor: default;
}

.kiwi-filterlist-add {
    display: flex;
    width: 100%;
    box-sizing: border-box;

    > input {
        flex-grow: 1;
        margin-right: 10px;
    }
}

.kiwi-filterlist-filter {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
}

.kiwi-filterlist-count {
    flex-shrink: 0;
    font-weight: 600;
    white-space: nowrap;
}

.kiwi-filterlist-filter-input {
    flex: 1;
    min-width: 0;

    > input {
        box-sizing: border-box;
        width: 100%;
    }
}

.kiwi-filterlist-sort {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    margin: 0;
    padding: 0;
    font: inherit;
    font-weight: 600;
    color: inherit;
    background: none;
    border: none;
    cursor: pointer;
    white-space: nowrap;

    > .fa {
        font-size: 0.85em;
    }

    &:hover {
        text-decoration: underline;
    }
}
</style>
