# MicAssign API notes and migration from Generic HTTP

What is known about the MicAssign Console Sync API and how to switch over from
a Generic HTTP setup. For
installing and using the module, see the [README](../README.md).

## Observed MicAssign API behavior

MicAssign documents three read-only endpoints in its Console Sync settings. All use HTTP GET, have no request body, and authenticate with `X-API-Key: <integration key>`.

| Endpoint                            | Successful response                                                                                                                                           | Observed errors                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `/api/console-sync/channel/:number` | Plain-text channel name; channel numbers are 1-indexed. An unassigned channel returns either its label or an empty body according to the integration setting. | HTTP 400 plain text for an invalid channel. HTTP 401 plain text for a missing or invalid key. |
| `/api/console-sync/assignments`     | JSON containing all exported assignments. MicAssign describes this as a debugging/advanced-scripting endpoint.                                                | HTTP 401 JSON with a `message` field for a missing or invalid key.                            |
| `/api/console-sync/debug`           | JSON used by **Test API**. Observed fields include `labelOrder`, optional `displayInfo`, and `settings`.                                                      | HTTP 401 JSON with a `message` field for a missing or invalid key.                            |

Each Console Sync integration has its own API key and follows one MicAssign screen. No browser cookies or MicAssign login session are required for these endpoints. The settings-management routes used by MicAssign's web UI do require the browser login, but this module does not call them.

This module deliberately uses the single-channel endpoint because it matches the common Generic HTTP setup and its plain-text behavior has been observed directly. It does not depend on the broader JSON response schemas, which are not documented in enough detail to make them a production contract.

The Console Sync page is marked **Under Development**. The API is explicit and API-key based, but it is not a separately versioned public API. Endpoint changes remain possible.

## Switching from Generic HTTP

If you previously read channel names with the Generic HTTP Requests module (one GET per channel to `/api/console-sync/channel/N` with an `X-API-Key` header), this module replaces those requests with one connection. Generic HTTP tries to parse the plain-text names as JSON and logs warnings; this module treats them as text.

1. Copy the current key from MicAssign's **Console Sync** page rather than reusing an old saved header. Regenerated keys invalidate old ones immediately.
2. Add a MicAssign connection, set **Channels to read** to match the integration, and confirm the names appear.
3. Change buttons from your old custom variables, for example `$(internal:custom_ch1_name)`, to this module's variables using Companion's variable picker. If the connection is named **MicAssign**, channel 1 is `$(MicAssign:channel_1_name)`. Keep your console actions and channel mapping unchanged.
4. Disable (do not delete) the old Generic HTTP trigger until you have run a full service or event with the module, so you can roll back quickly.
