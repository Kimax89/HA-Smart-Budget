# Vendor security rebuild: identical Alpine recipe for both supported architectures.
FROM alpine:3.25@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e AS busybox-security
ENV JOBS=2 SUDO_APK=apk REPODEST=/packages
RUN apk add --no-cache alpine-sdk git perl zip linux-headers openssl-dev utmps-dev utmps-static
WORKDIR /aports
RUN git init \
    && git remote add origin https://github.com/alpinelinux/aports.git \
    && git fetch --depth 1 origin 69dc1c05312f1ceb9859b3fbd2775adeb0a8f112 \
    && git checkout --detach FETCH_HEAD
WORKDIR /aports/main/busybox
RUN abuild-keygen -a -n \
    && cp /root/.config/abuild/*.pub /etc/apk/keys/ \
    && abuild -F -r \
    && mkdir /out \
    && cp /packages/main/*/busybox-1.38.0-r13.apk /packages/main/*/busybox-binsh-1.38.0-r13.apk /packages/main/*/ssl_client-1.38.0-r13.apk /root/.config/abuild/*.pub /out/

# Home Assistant build: only the Supervisor Ingress proxy may connect.
FROM node:24.24.0-alpine3.25@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
# Apply distribution security fixes and remove unused runtime package managers.
# The application runs with Node's standard library and installs no npm packages.
COPY --from=busybox-security /out/ /tmp/busybox-security/
RUN apk upgrade --no-cache \
    && cp /tmp/busybox-security/*.pub /etc/apk/keys/ \
    && apk add --no-cache su-exec /tmp/busybox-security/*.apk \
    && apk info -v busybox busybox-binsh ssl_client \
    && for key in /tmp/busybox-security/*.pub; do rm -f "/etc/apk/keys/$(basename "$key")"; done \
    && rm -rf /tmp/busybox-security \
    && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn /usr/local/bin/yarnpkg /usr/local/bin/corepack
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8099 DATA_DIR=/data INGRESS_ONLY=true
COPY package.json ./
COPY src ./src
COPY public ./public
COPY --chmod=755 container-entrypoint.sh /usr/local/bin/budget-entrypoint
ENTRYPOINT ["budget-entrypoint"]
EXPOSE 8099
CMD ["node", "src/server.js"]
