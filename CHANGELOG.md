# Changelog

Each section becomes the notes for that version's GitHub Release. Write it in
plain language: what changed for the person running Companion.

## 0.1.7

- If some channels fail to load, the channels that did load are now updated instead of the whole refresh being thrown away. The failed channel numbers are shown in the status and log.
- A full refresh now sends at most six requests at a time instead of all channels at once.
- Fixed a case where changing settings while the connection was still starting could leave an extra background refresh running, even after the connection was removed.
- Removed the old `micassign` ID from the module's list of previous names; no published module used it.
- The help page now describes the `last_successful_sync` and `last_error` variables.

## 0.1.6

- No changes to how the module works. The maintainer contact now points to GitHub instead of a personal email address.

## 0.1.5

- No changes to how the module works. Project files now follow Bitfocus's module template, and the README points to Companion's module list as the normal way to install.

## 0.1.4

- The module's ID is now `micassign-consolesync`, matching its official Bitfocus name, so it can be listed in Companion's module store.
- Existing MicAssign connections carry over automatically; no setup changes are needed.
- The download file is now named `micassign-consolesync-<version>.tgz`.

## 0.1.3

- First numbered release of the MicAssign module.
- Changing the connection settings while names are being fetched no longer
  lets old results overwrite the new ones.
- A long outage now shows one log message instead of one every refresh, plus a
  message when the connection recovers.
- Clearer error messages for timeouts and network problems (for example, when
  the server name cannot be found).
- Maintainer details and credit to micassign.com added to the help page.
