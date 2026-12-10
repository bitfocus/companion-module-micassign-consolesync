# Security

Please do not open a public issue for a security problem. Report it privately
using GitHub's **Security > Report a vulnerability** form on this repository,
or email the maintainer, Mike Moore, at mike@emmauschurch.com.

## Handling credentials

- The MicAssign Console Sync API key belongs only in Companion's secret
  **Console Sync API key** field. Never commit it, paste it into issues, or
  include it in screenshots or logs.
- Do not commit Companion configuration exports (`*.companionconfig`) or `.env`
  files; they can contain keys.
- If a key is exposed, regenerate it in MicAssign under
  **Settings > Console Sync**, then update the Companion connection.

The module only sends HTTP GET requests to the configured MicAssign server and
never modifies MicAssign, Planning Center or Console Sync settings.
