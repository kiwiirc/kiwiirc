<template>
    <form class="u-form kiwi-channelexceptlist" @submit.prevent="">
        <div v-if="areWeAnOp" class="kiwi-exceptlist-add u-form">
            <input
                v-model="exceptMask"
                type="text"
                class="u-input"
                placeholder="*!*@*"
                @keydown="exceptKeyDown"
            >
            <a class="u-button u-button-secondary" @click="addExcept()">
                {{ $t('excepts_add') }}
            </a>
        </div>

        <a
            class="kiwi-exceptlist-refresh"
            :class="{ 'u-link': !is_refreshing && !clickUpdateTimeout }"
            @click="clickUpdateExceptlist"
        >
            {{ $t('excepts_refresh') }}
        </a>

        <div v-if="exceptList.length > 0" class="kiwi-exceptlist-filter">
            <div class="kiwi-exceptlist-count">
                {{ $t('excepts_count', { count: sortedExceptList.length }) }}
            </div>
            <div class="kiwi-exceptlist-filter-input">
                <input
                    v-model="exceptFilter"
                    type="text"
                    class="u-input"
                    :placeholder="$t('filter_excepts')"
                    autocomplete="off"
                    spellcheck="false"
                >
            </div>
        </div>

        <div
            v-if="exceptList.length > 0"
            :class="{ 'kiwi-sidebar-settings-access-restricted': !areWeAnOp }"
            class="kiwi-sidebar-settings-access-table"
        >
            <div class="kiwi-sidebar-settings-access-table-header">
                <button
                    type="button"
                    class="kiwi-exceptlist-sort"
                    :aria-sort="ariaSort('user')"
                    @click="setSort('user')"
                >
                    {{ $t('excepts_user') }}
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
                    class="kiwi-exceptlist-sort"
                    :aria-sort="ariaSort('by')"
                    @click="setSort('by')"
                >
                    {{ $t('excepts_by') }}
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
                    class="kiwi-exceptlist-sort"
                    :aria-sort="ariaSort('date')"
                    @click="setSort('date')"
                >
                    {{ $t('excepts_date') }}
                    <i
                        v-if="sortKey === 'date'"
                        :class="sortDir === 'asc' ? 'fa fa-caret-up' : 'fa fa-caret-down'"
                        aria-hidden="true"
                    />
                </button>
            </div>
            <div v-if="areWeAnOp" class="kiwi-sidebar-settings-access-table-header" />

            <template v-for="except in sortedExceptList">
                <div
                    :key="`mask${except.except}`"
                    class="kiwi-sidebar-settings-access-mask"
                >
                    {{ displayMask(except.except) }}
                </div>
                <div
                    :key="`who${except.except}`"
                    class="kiwi-sidebar-settings-access-who"
                >
                    {{ except.except_by }}
                </div>
                <div
                    :key="`when${except.except}`"
                    class="kiwi-sidebar-settings-access-when"
                    :title="(new Date(except.except_at * 1000)).toLocaleString({
                        year: 'numeric', month: '2-digit', day: '2-digit',
                    })"
                >
                    {{
                        (new Date(except.except_at * 1000)).toLocaleDateString({
                            year: "numeric", month: "2-digit", day: "2-digit",
                        })
                    }}
                </div>
                <div
                    v-if="areWeAnOp"
                    :key="`actions${except.except}`"
                    class="kiwi-sidebar-settings-access-actions"
                >
                    <i class="fa fa-trash" aria-hidden="true" @click="removeExcept(except.except)" />
                </div>
            </template>
        </div>
        <div v-else-if="is_refreshing">
            {{ $t('excepts_refreshing') }}
        </div>
        <div v-else>
            {{ $t('excepts_nobody') }}
        </div>
    </form>
</template>

<script>
'kiwi public';

import * as IrcdDiffs from '@/helpers/IrcdDiffs';
import * as Misc from '@/helpers/Misc';

export default {
    props: ['buffer'],
    data() {
        return {
            exceptMask: '',
            exceptList: [],
            is_refreshing: false,
            clickUpdateTimeout: 0,
            exceptFilter: '',
            sortKey: 'date',
            sortDir: 'desc',
        };
    },
    computed: {
        extban() {
            return IrcdDiffs.extbanAccount(this.buffer.getNetwork());
        },
        exceptMode() {
            const client = this.buffer.getNetwork().ircClient;
            return client.exceptModeLetter ? client.exceptModeLetter() : 'e';
        },
        areWeAnOp() {
            return this.buffer.isUserAnOp(this.buffer.getNetwork().nick);
        },
        filteredExceptList() {
            const nickFilter = this.exceptFilter;
            if (!nickFilter) {
                return this.exceptList;
            }

            return this.exceptList.filter((except) => {
                const displayed = this.displayMask(except.except || '');
                return displayed.indexOf(nickFilter) !== -1;
            });
        },
        sortedExceptList() {
            const direction = this.sortDir === 'asc' ? 1 : -1;
            const key = this.sortKey;

            return this.filteredExceptList.slice().sort((a, b) => {
                let result = 0;

                if (key === 'date') {
                    result = (a.except_at || 0) - (b.except_at || 0);
                } else if (key === 'by') {
                    result = Misc.strCompare(a.except_by || '', b.except_by || '');
                } else {
                    result = Misc.strCompare(
                        this.displayMask(a.except || ''),
                        this.displayMask(b.except || ''),
                    );
                }

                if (result === 0) {
                    result = Misc.strCompare(a.except || '', b.except || '');
                }

                return result * direction;
            });
        },
    },
    watch: {
        buffer() {
            this.exceptList = [];
            this.is_refreshing = false;
            this.clickUpdateTimeout = 0;
            this.exceptFilter = '';
            this.sortKey = 'date';
            this.sortDir = 'desc';
            this.updateExceptlist();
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

            const modeLetter = this.exceptMode;
            event.modes.forEach((change) => {
                if (change.mode.length !== 2 || change.mode[1] !== modeLetter) {
                    return;
                }

                if (change.mode[0] === '+') {
                    this.exceptList.push({
                        except: change.param,
                        except_at: Math.floor(event.time / 1000),
                        except_by: event.nick,
                        channel: event.target,
                    });
                } else if (change.mode[0] === '-') {
                    this.exceptList = this.exceptList.filter((except) => (
                        except.except !== change.param
                    ));
                }
            });
        });

        this.updateExceptlist();
    },
    methods: {
        displayMask(mask) {
            return mask.replace(this.extban + ':', '');
        },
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
        clickUpdateExceptlist() {
            if (this.clickUpdateTimeout) {
                return;
            }

            this.clickUpdateTimeout = setTimeout(() => {
                this.clickUpdateTimeout = 0;
            }, 4000);

            this.updateExceptlist();
        },
        updateExceptlist() {
            if (this.is_refreshing || this.buffer.getNetwork().state !== 'connected') {
                return;
            }

            const channelName = this.buffer.name;
            const network = this.buffer.getNetwork();
            this.is_refreshing = true;

            network.ircClient.exceptList(channelName, (event) => {
                const currentNetwork = this.buffer.getNetwork();
                const bufferMatches = currentNetwork.ircClient
                    .caseCompare(this.buffer.name, event.channel);

                if (!bufferMatches || network !== currentNetwork) {
                    return;
                }

                this.exceptList = event.excepts;
                this.is_refreshing = false;
            });
        },
        addExcept() {
            const mask = this.exceptMask.trim();
            if (!mask) {
                return;
            }
            const ircClient = this.buffer.getNetwork().ircClient;
            ircClient.addExcept(this.buffer.name, mask);

            this.exceptMask = '';
        },
        removeExcept(mask) {
            const channelName = this.buffer.name;
            this.buffer.getNetwork().ircClient.removeExcept(channelName, mask);
        },
        exceptKeyDown(event) {
            if (event.key === 'Enter') {
                event.preventDefault();
                this.addExcept();
            }
        },
    },
};
</script>

<style lang="less">
.kiwi-channelexceptlist {
    display: flex;
    flex-direction: column;
    row-gap: 10px;
    margin: 10px 0;
}

.kiwi-exceptlist-refresh:not(.u-link) {
    cursor: default;
}

.kiwi-exceptlist-add {
    display: flex;
    width: 100%;
    box-sizing: border-box;

    > input {
        flex-grow: 1;
        margin-right: 10px;
    }
}

.kiwi-exceptlist-filter {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
}

.kiwi-exceptlist-count {
    flex-shrink: 0;
    font-weight: 600;
    white-space: nowrap;
}

.kiwi-exceptlist-filter-input {
    flex: 1;
    min-width: 0;

    > input {
        box-sizing: border-box;
        width: 100%;
    }
}

.kiwi-exceptlist-sort {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    margin: 0;
    padding: 0;
    font: inherit;
    font-weight: 600;
    color: inherit;
    text-align: left;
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
