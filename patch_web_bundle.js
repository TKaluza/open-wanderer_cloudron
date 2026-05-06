const fs = require("fs")
const path = require("path")

const root = "/app/code/web/build"
const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#242734"/><path fill="#fff" d="M32 12a20 20 0 1 0 0 40 20 20 0 0 0 0-40Zm0 6a14 14 0 0 1 11.3 22.3L23.7 20.7A14 14 0 0 1 32 18Zm0 28a14 14 0 0 1-11.3-22.3l19.6 19.6A14 14 0 0 1 32 46Z"/></svg>`

function files(dir) {
    const result = []
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
            result.push(...files(full))
        } else if (entry.isFile() && full.endsWith(".js")) {
            result.push(full)
        }
    }
    return result
}

let mapDefaultReplacements = 0
let logoFallbackReplacements = 0
let signupBlockReplacements = 0

for (const file of files(root)) {
    let content = fs.readFileSync(file, "utf8")
    const original = content

    content = content.replaceAll('base:"OpenFreeMap"', () => {
        mapDefaultReplacements += 1
        return 'base:"OpenHikingMap"'
    })

    const throwLogoError = 'console.error("Error fetching image:", error2);\n    throw error2;'
    const returnFallbackLogo = `console.error("Error fetching image:", error2);\n    const fallbackSvg = ${JSON.stringify(fallbackSvg)};\n    return \`data:image/svg+xml;base64,\${Buffer.from(fallbackSvg).toString("base64")}\`;`
    content = content.replaceAll(throwLogoError, () => {
        logoFallbackReplacements += 1
        return returnFallbackLogo
    })

    const throwSignupError = 'if (public_env.PUBLIC_DISABLE_SIGNUP === "true") {\n    throw new ClientResponseError({ status: 401, response: { messgage: "Forbidden" } });\n  }'
    const returnSignupError = 'if (public_env.PUBLIC_DISABLE_SIGNUP === "true") {\n    return json({ message: "Forbidden" }, { status: 401 });\n  }'
    content = content.replaceAll(throwSignupError, () => {
        signupBlockReplacements += 1
        return returnSignupError
    })

    if (content !== original) {
        fs.writeFileSync(file, content)
    }
}

if (mapDefaultReplacements === 0) {
    throw new Error("failed to patch default map style")
}

if (logoFallbackReplacements === 0) {
    throw new Error("failed to patch OIDC provider logo fallback")
}

if (signupBlockReplacements === 0) {
    throw new Error("failed to patch disabled signup response")
}

console.log(`[cloudron] patched web bundle: map defaults=${mapDefaultReplacements}, logo fallbacks=${logoFallbackReplacements}, signup blocks=${signupBlockReplacements}`)
