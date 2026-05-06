const pbUrl = process.env.POCKETBASE_INTERNAL_URL || "http://127.0.0.1:8090"
const setupEmail = process.env.POCKETBASE_SETUP_EMAIL
const setupPassword = process.env.POCKETBASE_SETUP_PASSWORD
const adminEmail = process.env.POCKETBASE_ADMIN_EMAIL || "admin@cloudron.local"
const adminPassword = process.env.POCKETBASE_ADMIN_PASSWORD || "changeme123"
const oidcOnly = (process.env.WANDERER_OIDC_ONLY || "true").toLowerCase() === "true"
const smtpEnabled = (process.env.POCKETBASE_SMTP_ENABLED || "false").toLowerCase() === "true"

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms))
}

async function request(path, options = {}) {
    const response = await fetch(`${pbUrl}${path}`, {
        ...options,
        headers: {
            "content-type": "application/json",
            ...(options.headers || {})
        }
    })

    if (!response.ok) {
        const body = await response.text()
        throw new Error(`${options.method || "GET"} ${path} failed: ${response.status} ${body}`)
    }

    const text = await response.text()
    return text ? JSON.parse(text) : null
}

async function waitForPocketBase() {
    for (let i = 0; i < 120; i += 1) {
        try {
            await request("/api/health")
            return
        } catch {
            await sleep(1000)
        }
    }
    throw new Error("PocketBase did not become ready")
}

async function authSetupSuperuser() {
    if (!setupEmail || !setupPassword) {
        throw new Error("missing setup superuser credentials")
    }

    return request("/api/collections/_superusers/auth-with-password", {
        method: "POST",
        body: JSON.stringify({
            identity: setupEmail,
            password: setupPassword
        })
    })
}

function oidcProviderFromEnv() {
    const provider = {
        name: "oidc",
        displayName: process.env.CLOUDRON_OIDC_PROVIDER_NAME || "Cloudron",
        clientId: process.env.CLOUDRON_OIDC_CLIENT_ID,
        clientSecret: process.env.CLOUDRON_OIDC_CLIENT_SECRET,
        authURL: process.env.CLOUDRON_OIDC_AUTH_ENDPOINT,
        tokenURL: process.env.CLOUDRON_OIDC_TOKEN_ENDPOINT,
        userInfoURL: process.env.CLOUDRON_OIDC_PROFILE_ENDPOINT,
        pkce: true
    }

    const missing = ["clientId", "clientSecret", "authURL", "tokenURL", "userInfoURL"].filter((key) => !provider[key])
    if (missing.length) {
        console.log(`[cloudron] incomplete OIDC environment; skipping OIDC setup: ${missing.join(", ")}`)
        return null
    }

    return provider
}

async function configureUsersAuth(token) {
    const provider = oidcProviderFromEnv()
    if (!provider && oidcOnly) {
        throw new Error("OIDC-only mode is enabled but Cloudron OIDC environment is incomplete")
    }

    const users = await request("/api/collections/users", {
        headers: { authorization: token }
    })

    const body = {}

    if (provider) {
        const oauth2 = users.oauth2 || {}
        oauth2.enabled = true
        oauth2.mappedFields = {
            ...(oauth2.mappedFields || {}),
            id: "",
            name: "name",
            username: "username",
            avatarURL: ""
        }
        oauth2.providers = (oauth2.providers || []).filter((item) => item.name !== provider.name)
        oauth2.providers.push(provider)
        body.oauth2 = oauth2
    }

    if (oidcOnly) {
        const passwordAuth = users.passwordAuth || {}
        passwordAuth.enabled = false
        passwordAuth.identityFields = passwordAuth.identityFields?.length ? passwordAuth.identityFields : ["email", "username"]
        body.passwordAuth = passwordAuth
        body.createRule = '@request.context = "oauth2"'
    }

    if (!Object.keys(body).length) {
        return
    }

    await request("/api/collections/users", {
        method: "PATCH",
        headers: { authorization: token },
        body: JSON.stringify(body)
    })

    if (provider) {
        console.log("[cloudron] OIDC provider configured")
    }
    if (oidcOnly) {
        console.log("[cloudron] regular user password auth and direct signup disabled; OAuth2 signup remains enabled")
    }
}

async function configureMailSettings(token) {
    if (!smtpEnabled) {
        return
    }

    const settings = await request("/api/settings", {
        headers: { authorization: token }
    })

    const smtp = {
        ...(settings.smtp || {}),
        enabled: true,
        host: process.env.POCKETBASE_SMTP_HOST || "",
        port: Number(process.env.POCKETBASE_SMTP_PORT || 25),
        username: process.env.POCKETBASE_SMTP_USERNAME || "",
        password: process.env.POCKETBASE_SMTP_PASSWORD || "",
        authMethod: process.env.POCKETBASE_SMTP_AUTH_METHOD || "",
        tls: (process.env.POCKETBASE_SMTP_TLS || "false").toLowerCase() === "true",
        localName: settings.smtp?.localName || ""
    }

    const meta = {
        ...(settings.meta || {}),
        appURL: process.env.ORIGIN || settings.meta?.appURL || "",
        senderName: process.env.POCKETBASE_SMTP_SENDER_NAME || settings.meta?.senderName || "wanderer",
        senderAddress: process.env.POCKETBASE_SMTP_SENDER_ADDRESS || settings.meta?.senderAddress || ""
    }

    await request("/api/settings", {
        method: "PATCH",
        headers: { authorization: token },
        body: JSON.stringify({ meta, smtp })
    })

    console.log(`[cloudron] PocketBase SMTP configured for ${smtp.host}:${smtp.port} tls=${smtp.tls} auth=${smtp.authMethod || "default"}`)
}

async function ensureInitialAdmin(token) {
    const filter = encodeURIComponent(`email="${adminEmail}"`)
    const existing = await request(`/api/collections/_superusers/records?filter=${filter}`, {
        headers: { authorization: token }
    })

    if (existing.totalItems > 0) {
        console.log(`[cloudron] initial PocketBase superuser exists: ${adminEmail}`)
        return
    }

    await request("/api/collections/_superusers/records", {
        method: "POST",
        headers: { authorization: token },
        body: JSON.stringify({
            email: adminEmail,
            password: adminPassword,
            passwordConfirm: adminPassword
        })
    })

    console.log(`[cloudron] created initial PocketBase superuser ${adminEmail}`)
}

async function deleteSetupSuperuser(token, id) {
    if (!id) return

    try {
        await request(`/api/collections/_superusers/records/${id}`, {
            method: "DELETE",
            headers: { authorization: token }
        })
        console.log("[cloudron] temporary PocketBase setup superuser removed")
    } catch (error) {
        console.log(`[cloudron] failed to remove temporary setup superuser: ${error.message}`)
    }
}

async function main() {
    await waitForPocketBase()

    const auth = await authSetupSuperuser()
    try {
        await ensureInitialAdmin(auth.token)
        await configureMailSettings(auth.token)
        await configureUsersAuth(auth.token)
    } finally {
        await deleteSetupSuperuser(auth.token, auth.record && auth.record.id)
    }
}

main().catch((error) => {
    console.error(`[cloudron] setup failed: ${error.message}`)
    process.exit(1)
})
