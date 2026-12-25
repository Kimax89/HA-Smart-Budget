# syntax=docker/dockerfile:1@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183
# Official signed packages are archived for an offline, immutable installation.
ARG SOURCE_DATE_EPOCH=0
FROM node:26.15.1-alpine3.25@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33
ARG TARGETARCH
RUN --network=none --mount=type=bind,source=build/apk,target=/locked-apks,readonly \
    cd /locked-apks/${TARGETARCH} \
    && sha256sum -c SHA256SUMS \
    && apk --no-network --no-cache --repositories-file /dev/null add --upgrade ./*.apk \
    && apk info -v busybox busybox-binsh ssl_client \
    && rm -f /var/log/apk.log \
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
