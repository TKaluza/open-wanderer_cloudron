# Cloudron operations

This app bundles Wanderer's PocketBase backend. Do not install a separate
Cloudron PocketBase app for Wanderer.

## Services

| Service | Internal port | Notes |
| --- | --- | --- |
| wanderer-web | 3000 | Main Cloudron app domain |
| PocketBase | 8090 | Exposed through `POCKETBASE_DOMAIN` |
| Meilisearch | 127.0.0.1:7700 | Internal only |

Runtime state lives in `/app/data`.

## Authentication

Regular Wanderer users are OIDC-only by default:

- `PUBLIC_DISABLE_SIGNUP=true` hides the app signup flow.
- `WANDERER_OIDC_ONLY=true` disables PocketBase password auth for regular
  users.
- PocketBase `users.createRule` is set to `@request.context = "oauth2"`, so
  OIDC can create users while direct anonymous user creation is blocked.

PocketBase `_superusers` stay separate and still use password login for backend
administration.

## OIDC

Cloudron provides the OIDC values through the `oidc` addon:

- `CLOUDRON_OIDC_PROVIDER_NAME`
- `CLOUDRON_OIDC_CLIENT_ID`
- `CLOUDRON_OIDC_CLIENT_SECRET`
- `CLOUDRON_OIDC_AUTH_ENDPOINT`
- `CLOUDRON_OIDC_TOKEN_ENDPOINT`
- `CLOUDRON_OIDC_PROFILE_ENDPOINT`

The manifest registers:

    /login/redirect

The setup helper configures the PocketBase `users` collection with provider
`oidc`, display name from Cloudron, and username mapping from PocketBase's
normalized OAuth `username` field.

## Mail

Cloudron's `sendmail` addon provides:

- `CLOUDRON_MAIL_SMTP_SERVER`
- `CLOUDRON_MAIL_SMTP_PORT`
- `CLOUDRON_MAIL_SMTP_USERNAME`
- `CLOUDRON_MAIL_SMTP_PASSWORD`
- `CLOUDRON_MAIL_FROM`
- `CLOUDRON_MAIL_FROM_DISPLAY_NAME`

The setup helper writes these into PocketBase mail settings with:

- TLS: off
- Auth method: `LOGIN`

Cloudron's normal SMTP port is plaintext inside the app network. `LOGIN` avoids
Go's PLAIN-over-cleartext rejection.

## Verification

After startup, app logs should include:

    [cloudron] Meilisearch is ready
    [cloudron] PocketBase SMTP configured ...
    [cloudron] OIDC provider configured
    [cloudron] regular user password auth and direct signup disabled; OAuth2 signup remains enabled

In PocketBase:

- Collections -> users -> OAuth2 includes provider `oidc`.
- Collections -> users -> Options has password auth disabled.
- Settings -> Mail settings has SMTP enabled with auth method `LOGIN`.

Backups are handled by Cloudron and include `/app/data`, which contains
PocketBase data, uploads, generated keys, and Meilisearch local data.
