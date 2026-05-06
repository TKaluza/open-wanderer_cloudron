#!/bin/bash
set -eu

usage() {
    cat <<'EOF'
Usage: scripts/cloudron-install.sh --image IMAGE --location LOCATION [--pocketbase-domain DOMAIN] [-- CLOUDRON_ARGS...]

Examples:
  scripts/cloudron-install.sh --image registry.example.com/open-wanderer-cloudron:0.1.6 --location wanderer.example.com
  scripts/cloudron-install.sh --image registry.example.com/open-wanderer-cloudron:0.1.6 --location example.com
EOF
}

image=""
location=""
pocketbase_domain=""
extra_args=()

while [[ $# -gt 0 ]]; do
    case "$1" in
        --image)
            image="${2:-}"
            shift 2
            ;;
        --location)
            location="${2:-}"
            shift 2
            ;;
        --pocketbase-domain)
            pocketbase_domain="${2:-}"
            shift 2
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        --)
            shift
            extra_args=("$@")
            break
            ;;
        *)
            echo "Unknown argument: $1" >&2
            usage >&2
            exit 1
            ;;
    esac
done

if [[ -z "${image}" || -z "${location}" ]]; then
    usage >&2
    exit 1
fi

if [[ -z "${pocketbase_domain}" ]]; then
    IFS='.' read -r -a labels <<< "${location}"
    if [[ ${#labels[@]} -eq 1 ]]; then
        pocketbase_domain="${location}-pb"
    elif [[ ${#labels[@]} -eq 2 ]]; then
        pocketbase_domain="wanderer-pb.${location}"
    else
        app_label="${labels[0]}"
        base_domain="${location#*.}"
        pocketbase_domain="${app_label}-pb.${base_domain}"
    fi
fi

echo "Installing ${image}"
echo "Location: ${location}"
echo "Secondary domain POCKETBASE_DOMAIN: ${pocketbase_domain}"

cloudron install \
    --image "${image}" \
    --location "${location}" \
    --secondary-domains "POCKETBASE_DOMAIN=${pocketbase_domain}" \
    "${extra_args[@]}"
