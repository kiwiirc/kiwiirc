<template>
    <div class="kiwi-channelinfo">
        <form class="u-form kiwi-channelinfo-basicmodes" @submit.prevent="">
            <label class="kiwi-channelinfo-topic">
                <span>{{ $t('channel_topic') }}</span>
                <textarea v-model.lazy="topic" rows="2" :readonly="!areWeAnOp" />
            </label>

            <div v-if="buffer.topics.length > 1" class="kiwi-channelinfo-previoustopics">
                <a class="u-link" @click="showPrevTopics = !showPrevTopics">
                    Previous topics
                    <i :class="`fa fa-caret-${showPrevTopics ? 'up' : 'down'}`" />
                </a>
                <ul v-if="showPrevTopics">
                    <li v-for="(topicText, idx) in prevTopics" :key="idx">
                        <span>{{ topicText }}</span>
                    </li>
                </ul>
            </div>

            <label v-if="showStandard('m')" class="u-checkbox-wrapper">
                <span>{{ $t('channel_moderated') }}</span>
                <input v-model="modeM" type="checkbox" :disabled="!areWeAnOp">
            </label>
            <label v-if="showStandard('i')" class="u-checkbox-wrapper">
                <span>{{ $t('channel_invite') }}</span>
                <input v-model="modeI" type="checkbox" :disabled="!areWeAnOp">
            </label>
            <label v-if="showStandard('s')" class="u-checkbox-wrapper">
                <span>{{ $t('channel_secret') }}</span>
                <input v-model="modeS" type="checkbox" :disabled="!areWeAnOp">
            </label>
            <label v-if="showStandard('t')" class="u-checkbox-wrapper">
                <span>{{ $t('channel_moderated_topic') }}</span>
                <input v-model="modeT" type="checkbox" :disabled="!areWeAnOp">
            </label>
            <label v-if="showStandard('n')" class="u-checkbox-wrapper">
                <span>{{ $t('channel_external') }}</span>
                <input v-model="modeN" type="checkbox" :disabled="!areWeAnOp">
            </label>
            <label
                v-for="mode in extraFlagModes"
                :key="mode.letter"
                class="u-checkbox-wrapper"
            >
                <span>{{ $t(mode.label) }}</span>
                <input
                    type="checkbox"
                    :checked="!!modeVal(mode.letter)"
                    :disabled="!areWeAnOp"
                    @change="setMode((($event.target.checked ? '+' : '-') + mode.letter))"
                >
            </label>
            <label v-if="showLimit" class="kiwi-channelinfo-password">
                <span>{{ $t('channel_mode_limit') }}</span>
                <input
                    v-model.lazy="modeLimit"
                    type="number"
                    min="0"
                    class="u-input"
                    :readonly="!areWeAnOp"
                >
            </label>
            <label v-if="showStandard('k')" class="kiwi-channelinfo-password">
                <span>{{ $t('password') }}</span>
                <input v-model.lazy="modeK" type="text" class="u-input" :readonly="!areWeAnOp">
            </label>
            <div v-if="showHistory" class="kiwi-channelinfo-history">
                <span>
                    {{ $t('channel_mode_history') }}
                </span>
                <div class="kiwi-channelinfo-history-fields">
                    <input
                        v-model="historyLines"
                        type="number"
                        min="1"
                        class="u-input"
                        :placeholder="$t('channel_mode_history_lines')"
                        :readonly="!areWeAnOp"
                    >
                    <input
                        v-model="historyTime"
                        type="text"
                        class="u-input"
                        :placeholder="$t('channel_mode_history_time')"
                        :readonly="!areWeAnOp"
                        @keydown.enter.prevent="applyHistory"
                    >
                    <a
                        v-if="areWeAnOp"
                        class="u-button u-button-secondary"
                        @click="applyHistory"
                    >{{ $t('channel_mode_history_apply') }}</a>
                </div>
                <p class="kiwi-channelinfo-history-hint">{{ $t('channel_mode_history_hint') }}</p>
            </div>
        </form>
    </div>
</template>

<script>
'kiwi public';

import * as ChannelModeSupport from '@/helpers/ChannelModeSupport';

// Helper to generate Vues computed methods for simple channel modes.
// Eg. +i, +n, etc
function generateComputedMode(mode) {
    return {
        get() {
            return this.modeVal(mode);
        },
        set(newVal) {
            return this.setMode((newVal ? '+' : '-') + mode);
        },
    };
}

// Helper to generate Vues computed methods for channel modes with a parameter
// Eg. "+k key"
function generateComputedModeWithParam(mode) {
    return {
        get() {
            let val = this.modeVal(mode);
            return val === false ?
                '' :
                val;
        },
        set(newVal) {
            if (newVal) {
                this.setMode('+' + mode, newVal);
            } else {
                this.setMode('-' + mode, this.modeVal(mode));
            }
        },
    };
}

export default {
    props: ['buffer'],
    data() {
        return {
            showPrevTopics: false,
            historyLines: '',
            historyTime: '',
        };
    },
    computed: {
        modeM: generateComputedMode('m'),
        modeI: generateComputedMode('i'),
        modeS: generateComputedMode('s'),
        modeT: generateComputedMode('t'),
        modeN: generateComputedMode('n'),
        modeK: generateComputedModeWithParam('k'),
        modeLimit: {
            get() {
                let val = this.modeVal('l');
                return val === false ? '' : val;
            },
            set(newVal) {
                if (newVal) {
                    this.setMode('+l', newVal);
                } else if (this.modeVal('l')) {
                    // Type C: the parameter is only sent when setting the mode.
                    this.setMode('-l');
                }
            },
        },
        extraFlagModes() {
            return ChannelModeSupport.extraFlagModes(this.buffer.getNetwork());
        },
        showLimit() {
            return ChannelModeSupport.showLimit(this.buffer.getNetwork());
        },
        showHistory() {
            return ChannelModeSupport.showHistory(this.buffer.getNetwork());
        },
        historyParam() {
            const value = this.buffer.modes.H;
            return value && value !== true ? String(value) : '';
        },
        topic: {
            get() {
                return this.buffer.topic;
            },
            set(newVal) {
                let newTopic = newVal.replace('\n', ' ');
                if (!newTopic.trim()) {
                    this.buffer.getNetwork().ircClient.raw(`TOPIC ${this.buffer.name} :`);
                } else {
                    this.buffer.getNetwork().ircClient.setTopic(this.buffer.name, newTopic);
                }
            },
        },
        prevTopics() {
            return this.buffer.topics.slice(1).filter((topic) => topic.trim());
        },
        areWeAnOp() {
            return this.buffer.isUserAnOp(this.buffer.getNetwork().nick);
        },
    },
    watch: {
        historyParam: {
            immediate: true,
            handler(value) {
                this.syncHistory(value);
            },
        },
    },
    methods: {
        showStandard(letter) {
            return ChannelModeSupport.showStandardMode(this.buffer.getNetwork(), letter);
        },
        syncHistory(value) {
            if (!value) {
                this.historyLines = '';
                this.historyTime = '';
                return;
            }
            const splitAt = value.indexOf(':');
            if (splitAt === -1) {
                this.historyLines = value;
                this.historyTime = '';
                return;
            }
            this.historyLines = value.slice(0, splitAt);
            this.historyTime = value.slice(splitAt + 1);
        },
        applyHistory() {
            if (!this.areWeAnOp) {
                return;
            }
            const lines = String(this.historyLines).trim();
            const time = String(this.historyTime).trim();
            if (!lines && !time) {
                if (this.modeVal('H')) {
                    this.setMode('-H');
                }
                return;
            }
            if (!lines || !time) {
                return;
            }
            this.setMode('+H', `${lines}:${time}`);
        },
        setMode(mode, param) {
            this.buffer.getNetwork().ircClient.raw('MODE', this.buffer.name, mode, param);
        },
        modeVal(mode) {
            let val = false;

            if (typeof this.buffer.modes[mode] === 'undefined') {
                // Specifically undefined = mode not set
                val = false;
            } else if (!this.buffer.modes[mode]) {
                // Falsy value = mode set without value
                val = true;
            } else {
                // Anything else = mode set with a value
                val = this.buffer.modes[mode];
            }

            return val;
        },
    },
};
</script>

<style lang="less">
.kiwi-channelinfo {
    .kiwi-channelinfo-topic {
        margin-bottom: 10px;
    }

    .kiwi-channelinfo-password {
        margin-top: 10px;
    }
}

.kiwi-channelinfo-previoustopics {
    margin-bottom: 10px;
}

.kiwi-channelinfo-previoustopics ul {
    margin-top: 0;
    margin-left: 6px;
}

.kiwi-channelinfo-history {
    margin-top: 10px;
}

.kiwi-channelinfo-history-fields {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 0.25em;

    input {
        width: auto;
        margin-top: 0;
    }

    input[type='number'] {
        width: 5.5em;
    }

    input[type='text'] {
        width: 6em;
    }
}

.kiwi-channelinfo-history-hint {
    margin: 0.35em 0 0;
    font-size: 0.85em;
    opacity: 0.85;
}
</style>
