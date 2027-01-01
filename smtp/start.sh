#!/bin/sh
set -eu

# Only the application shares this loopback. No inbound mail or public submission.
postconf -e \
    'myhostname = mail.amgdl.ru' \
    'mydestination =' \
    'alias_maps =' \
    'alias_database =' \
    'inet_protocols = ipv4' \
    'inet_interfaces = loopback-only' \
    'mynetworks = 127.0.0.1/32' \
    'smtpd_relay_restrictions = permit_mynetworks, reject' \
    'smtpd_recipient_limit = 1' \
    'message_size_limit = 65536' \
    'default_process_limit = 4' \
    'maillog_file = /dev/stdout' \
    'maximal_queue_lifetime = 8m' \
    'bounce_queue_lifetime = 0' \
    'minimal_backoff_time = 60s' \
    'queue_run_delay = 60s' \
    'smtp_tls_CAfile = /etc/ssl/certs/ca-certificates.crt' \
    'smtp_tls_security_level = verify' \
    'smtp_tls_mandatory_protocols = >=TLSv1.2' \
    'smtpd_client_restrictions =' \
    'relayhost =' \
    'smtp_sasl_auth_enable = no' \
    'smtp_sasl_password_maps ='

if [ -z "${SMTP_FROM:-}" ]; then
    postconf -e 'smtpd_client_restrictions = reject'
    echo "Mail delivery disabled until SMTP_FROM is configured."
elif [ -n "${SMTP_HOST:-}" ]; then
    case "$SMTP_HOST" in *[!a-zA-Z0-9.-]*) echo "Invalid SMTP_HOST" >&2; exit 1 ;; esac
    case "$SMTP_PORT" in ''|*[!0-9]*) echo "Invalid SMTP_PORT" >&2; exit 1 ;; esac
    [ "$SMTP_PORT" -gt 0 ] && [ "$SMTP_PORT" -le 65535 ] || exit 1
    relay="[$SMTP_HOST]:$SMTP_PORT"
    postconf -e "relayhost = $relay" 'smtp_tls_security_level = secure' 'smtp_tls_secure_cert_match = nexthop'
    if [ -n "${SMTP_USER:-}${SMTP_PASSWORD:-}" ]; then
        : "${SMTP_USER:?Missing SMTP_USER}" "${SMTP_PASSWORD:?Missing SMTP_PASSWORD}"
        (umask 077; printf '%s %s:%s\n' "$relay" "$SMTP_USER" "$SMTP_PASSWORD" > /run/relay-password)
        postconf -e 'smtp_sasl_auth_enable = yes' \
            'smtp_sasl_password_maps = texthash:/run/relay-password' \
            'smtp_sasl_tls_security_options = noanonymous'
    fi
elif [ -n "${SMTP_USER:-}${SMTP_PASSWORD:-}" ]; then
    echo "Missing SMTP_HOST for relay credentials" >&2
    exit 1
fi

unset SMTP_PASSWORD SMTP_USER
exec postfix start-fg
