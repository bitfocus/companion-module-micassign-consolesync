# MicAssign Companion module

A small, read-only [Bitfocus Companion](https://bitfocus.io/companion) module that shows MicAssign microphone/channel assignments in Companion. It reads each channel's assigned name from MicAssign's Console Sync API and makes it available as a Companion variable, for example to label console channels.

## What it does

- Reads channel names from MicAssign's Console Sync API.
- Stores each name in a Companion variable such as `channel_1_name`.
- Refreshes all configured channels on startup and, by default, every 30 seconds.
- Provides actions to refresh all channel names or one channel on demand.
- Reports authentication, network, timeout, and HTTP failures in the connection status and Companion log. A repeated failure is logged once, and recovery is logged when sync succeeds again.
- If some channels fail to load, updates the channels that did load and keeps the previous names for the rest, reporting which channels failed.

The module only sends authenticated HTTP GET requests. It cannot edit MicAssign assignments, screens, Planning Center data, API keys, or Console Sync settings.

## Install

In Companion, add a connection and search for **MicAssign**. Companion downloads the module from its module list; no file import is needed.

Optional test builds: this repository's **Releases** page also has `micassign-consolesync-<version>.tgz` files. To try one before it reaches the module list, download it under **Assets** and use **Modules > Import module package** in Companion. These are for testing only; use the module list for normal installs.

## Set up

1. In MicAssign, open **Settings > Console Sync**.
2. Create or select a console integration, choose its source screen and labels, and copy its API key.
3. Add a MicAssign connection in Companion.
4. Leave **MicAssign base URL** set to `https://micassign.com` unless you operate a different MicAssign server.
5. Paste the key into **Console Sync API key**.
6. Set **Channels to read** to the number of labels exported by that integration. The current known-good setup uses 24.
7. Leave auto-refresh at 30 seconds, or set it to 0 and use the refresh action manually.
8. Optional: turn on **Use custom variable descriptions** and enter a label beside any channel. For example, entering `Bodypack 6` for channel 6 displays **Channel 6 name: Bodypack 6** in Companion's variable picker.

Switching from an older Generic HTTP setup? See [API notes and migration](docs/api-and-migration.md).

## Actions

- **Refresh all channel names**: Fetches every configured channel, up to six at a time. Channels that load are updated even if others fail.
- **Refresh one channel name**: Fetches one channel and updates only that variable.

## Variables

- `channel_1_name` through `channel_N_name`, where N is **Channels to read**
- `last_successful_sync`
- `last_error`

Custom descriptions only change the names shown in Companion's variable picker. They do not change variable IDs such as `channel_6_name`, API responses, or values sent to the console. The toggle is off by default. Turning it off restores the standard descriptions and keeps your entered labels for later.

## Limitations

- MicAssign labels determine channel order. Channel 1 is the first selected label, channel 2 is the second, and so on. Reordering labels in MicAssign changes the mapping.
- If **Send Label Name** is selected in MicAssign, an unassigned channel returns its label, such as `Pack 2`. With **Send Empty**, it returns an empty string.
- Regenerating or deleting the MicAssign Console Sync API key immediately breaks clients using the old key.
- The Console Sync API is not a separately versioned public API, so endpoint changes remain possible. See [API notes](docs/api-and-migration.md).
- The module does not push names directly to an audio console. Existing Yamaha or other console actions should continue consuming the module variables.

## Releasing a new version

Releases are automatic. When a change reaches `main` with:

1. a higher `version` in `package.json` (plain `major.minor.patch`, never reused), and
2. a matching `## <version>` section in `CHANGELOG.md` describing the change in plain language,

the **Release** workflow tests and packages the module, then publishes `micassign-consolesync-<version>.tgz` as the Latest release with those notes. It refuses a version that is not higher than the last release, a missing changelog section, or a package whose built version does not match. Changes that do not raise the version publish nothing.

## Development

Requires Node.js 22.20+ (22.x) and the Yarn version pinned in `package.json`, run through Corepack.

```sh
corepack enable
yarn install --immutable
yarn format:check
yarn lint
yarn test
yarn package
```

`yarn test` builds the TypeScript and runs three suites with controlled HTTP-response stubs:

- `test/client.test.mjs`: plain-text and empty names, non-JSON text, authentication failure, HTTP 500, timeouts, network failures, unsafe base URLs and invalid channels.
- `test/config.test.mjs`: defaults, normalization and custom variable descriptions.
- `test/main.test.mjs`: the module lifecycle through a minimal fake Companion context. It covers startup publication, partial-failure handling, limited concurrent requests, no duplicate polling after overlapping restarts, status values, a missing API key, single-channel refresh, channel-count changes, and discarding a refresh that finishes after the configuration changes.

These tests do not replace a staged test in a real Companion installation. `yarn package` validates and packages the module using Bitfocus's module tooling and writes `micassign-consolesync-<version>.tgz`. GitHub Actions runs the same checks on every pull request and push to `main`.

Project layout:

- `src/`: module source (TypeScript), compiled to `dist/`
- `test/`: automated tests
- `companion/`: module manifest and the help page shown in Companion
- `docs/`: API notes and migration background
- `.github/workflows/`: checks (`ci.yml`) and automatic releases (`release.yml`)

## Credits

- Module author and maintainer: Mike Moore ([@mikecreates86](https://github.com/mikecreates86)).
- [MicAssign](https://micassign.com) and its Console Sync API are provided by
  micassign.com. This module is a community integration that reads that API; MicAssign
  is a trademark of its owner.
