# Home Assistant build: only the Supervisor Ingress proxy may connect.
FROM node:24.24.0-trixie-slim
# Apply distribution security fixes and remove unused runtime package managers.
# The application runs with Node's standard library and installs no npm packages.
RUN apt-get update \
    && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends util-linux \
    && rm -rf /var/lib/apt/lists/* /usr/local/lib/node_modules /opt/yarn-* \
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
