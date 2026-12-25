'kiwi public';

// Channel settings follow what the server advertises in ISUPPORT (numeric 005,
// token CHANMODES), not a fixed network. Letters that mean different things on
// different IRCds are limited to the families where the meaning is known:
// InspIRCd, UnrealIRCd and Solanum.

const EXTRA_FLAGS = [
    {
        letter: 'c',
        label: 'channel_mode_nocolor',
        families: ['inspircd', 'unreal', 'solanum'],
    },
    {
        letter: 'S',
        label: 'channel_mode_stripcolor',
        families: ['inspircd', 'unreal'],
    },
    {
        letter: 'T',
        label: 'channel_mode_nonotice',
        families: ['inspircd', 'unreal'],
    },
    {
        letter: 'M',
        label: 'channel_mode_regonlyspeak',
        families: ['inspircd', 'unreal'],
    },
    {
        letter: 'N',
        label: 'channel_mode_nonick',
        families: ['inspircd', 'unreal'],
    },
    {
        letter: 'D',
        label: 'channel_mode_delayjoin',
        families: ['inspircd', 'unreal'],
    },
    {
        letter: 'R',
        label: 'channel_mode_regonly',
        families: ['inspircd', 'unreal'],
    },
    {
        letter: 'z',
        label: 'channel_mode_ssl',
        families: ['inspircd', 'unreal'],
    },
];

export function ircdFamily(network) {
    const ircd = String((network && network.ircd) || '').toLowerCase();
    if (ircd.indexOf('inspircd') !== -1) {
        return 'inspircd';
    }
    if (ircd.indexOf('unreal') !== -1) {
        return 'unreal';
    }
    if (
        ircd.indexOf('solanum') !== -1
        || ircd.indexOf('charybdis') !== -1
        || ircd.indexOf('ircd-seven') !== -1
    ) {
        return 'solanum';
    }
    return '';
}

function serverChanModes(network) {
    const modes = network && network.server_modes;
    if (!Array.isArray(modes) || modes.length < 4) {
        return null;
    }
    return modes;
}

function groupHas(modes, letter) {
    return modes.some((group) => group.indexOf(letter) !== -1);
}

// RFC modes Kiwi already exposes. Shown until 005 arrives, then only if advertised.
export function showStandardMode(network, letter) {
    const modes = serverChanModes(network);
    if (!modes) {
        return true;
    }
    return groupHas(modes, letter);
}

export function extraFlagModes(network) {
    const modes = serverChanModes(network);
    if (!modes) {
        return [];
    }
    const family = ircdFamily(network);
    const flags = modes[3] || '';
    return EXTRA_FLAGS.filter((mode) => {
        if (flags.indexOf(mode.letter) === -1) {
            return false;
        }
        return mode.families.indexOf(family) !== -1;
    });
}

// +l is in the IRC base. +H lines:duration is InspIRCd chanhistory only.
export function showLimit(network) {
    return showStandardMode(network, 'l');
}

export function showHistory(network) {
    const modes = serverChanModes(network);
    if (!modes || ircdFamily(network) !== 'inspircd') {
        return false;
    }
    return (modes[2] || '').indexOf('H') !== -1;
}

function tokenLetter(token, fallback) {
    if (typeof token === 'string' && token) {
        return token.charAt(0);
    }
    return fallback;
}

export function accessLists(network) {
    const modes = serverChanModes(network);
    if (!modes) {
        return {
            banlist: true,
            filterlist: false,
            exceptlist: false,
            invitelist: false,
        };
    }

    const lists = modes[0] || '';
    const exceptLetter = tokenLetter(network.excepts_token, 'e');
    const inviteLetter = tokenLetter(network.invex_token, 'I');

    return {
        banlist: lists.indexOf('b') !== -1,
        exceptlist: lists.indexOf(exceptLetter) !== -1 || !!network.excepts_token,
        invitelist: lists.indexOf(inviteLetter) !== -1 || !!network.invex_token,
        // +g is a list on InspIRCd (numerics 941/940). On Solanum the same
        // letter is a flag with another meaning, so the list stays hidden.
        filterlist: ircdFamily(network) === 'inspircd' && lists.indexOf('g') !== -1,
    };
}
