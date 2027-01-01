FROM alpine:3.23
RUN apk add --no-cache postfix ca-certificates cyrus-sasl-login
COPY start.sh /usr/local/bin/start-mail
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD postfix status
ENTRYPOINT ["/bin/sh", "/usr/local/bin/start-mail"]
