# MicAssign

This module reads channel names from MicAssign's read-only Console Sync API.

1. Open **MicAssign > Settings > Console Sync**.
2. Copy the API key for the integration that follows your console's source screen.
3. Paste it into this connection's **Console Sync API key** field.
4. Set the channel count to the number of exported labels.

Use Companion's variable picker to select `channel_1_name` through `channel_N_name` from this connection in your existing console label/name actions.

To make channels easier to identify in the variable picker, turn on **Use custom variable descriptions** and enter a label for each desired channel. This changes only the displayed description. The toggle is off by default.

MicAssign and its Console Sync API are provided by [micassign.com](https://micassign.com). This module is maintained by Mike Moore.

The module never edits MicAssign or Planning Center data. See README.md for API details, testing, migration guidance, and limitations.
