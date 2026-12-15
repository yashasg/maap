ARG NODE_IMAGE_VERSION="22.23.4-alpine"
ARG PNPM_VERSION="12.3.4"
# Keep in sync with the prisma/@prisma/* versions in package.json
ARG PRISMA_VERSION="7.10.0"

FROM rust:1.100.0-alpine AS rust-builder
RUN apk add --no-cache musl-dev
WORKDIR /app/rust
COPY package.json /app/package.json
COPY rust/Cargo.toml rust/Cargo.lock ./
RUN mkdir src && echo 'fn main() {}' > src/main.rs \
    && cargo build --release --locked \
    && cargo clean --release -p maap-server \
    && rm -rf src
COPY rust/src ./src
RUN cargo build --release --locked

# Install dependencies only when needed
FROM node:${NODE_IMAGE_VERSION} AS deps
ARG PNPM_VERSION

# Check https://github.com/nodejs/docker-node/tree/b4117f9333da4138b03a546ec926ef50a31506c3#nodealpine to understand why libc6-compat might be needed.
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Workspace packages (@umami/api-client, @umami/mcp) must be present for a frozen install.
COPY packages/api-client/package.json ./packages/api-client/
COPY packages/mcp/package.json ./packages/mcp/
COPY packages/mcp/bin ./packages/mcp/bin/
RUN npm install -g pnpm@${PNPM_VERSION}

RUN printf 'strictDepBuilds: false\n' >> pnpm-workspace.yaml

RUN pnpm install --frozen-lockfile

# Rebuild the source code only when needed
FROM node:${NODE_IMAGE_VERSION} AS builder
ARG PNPM_VERSION
WORKDIR /app
# build:openapi shells out to pnpm, so the builder stage needs it too
RUN npm install -g pnpm@${PNPM_VERSION}
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages/api-client/node_modules ./packages/api-client/node_modules
COPY --from=deps /app/packages/mcp/node_modules ./packages/mcp/node_modules
COPY . .
COPY docker/proxy.ts ./src

ARG BASE_PATH

ENV BASE_PATH=$BASE_PATH
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="postgresql://user:pass@localhost:5432/dummy"

ARG SKIP_BUILD_GEO
ENV SKIP_BUILD_GEO=$SKIP_BUILD_GEO

RUN MAAP_DOCKER_PROXY=1 pnpm build:docker

# Companion for one-shot migrations and explicit Next.js rollback.
FROM node:${NODE_IMAGE_VERSION} AS node-runtime
WORKDIR /app

ARG NODE_OPTIONS
ARG PNPM_VERSION
ARG PRISMA_VERSION

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_OPTIONS=$NODE_OPTIONS

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs
# Bootstrap pnpm with the bundled npm, then remove npm in the same layer so the
# vulnerable packages vendored inside the npm CLI are not shipped in the final
# image. pnpm is the only package manager needed at build and runtime.
RUN set -x \
    && apk add --no-cache curl libc6-compat \
    && npm install -g pnpm@${PNPM_VERSION} \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

RUN echo {} > package.json

# Apply the shared security overrides to the runner's separate dependency install.
COPY pnpm-workspace.yaml /tmp/pnpm-workspace.yaml
RUN printf "allowBuilds:\n  '@prisma/engines': true\n  prisma: false\nverifyDepsBeforeRun: false\n" > pnpm-workspace.yaml \
    && awk '/^overrides:/{f=1;print;next} f&&/^[^ #]/{f=0} f' /tmp/pnpm-workspace.yaml >> pnpm-workspace.yaml \
    && rm /tmp/pnpm-workspace.yaml

# Script dependencies
RUN pnpm add dotenv \
    prisma@${PRISMA_VERSION} \
    @prisma/client@${PRISMA_VERSION} \
    @prisma/adapter-pg@${PRISMA_VERSION}

# Assert the @prisma/engines postinstall actually downloaded the engine
# binaries. If pnpm blocked the build script (e.g. allowBuilds not honored by
# the installed pnpm version), prisma would try to download engines at runtime
# as the non-root user and fail with a permissions error.
RUN ls node_modules/.pnpm/@prisma+engines@${PRISMA_VERSION}/node_modules/@prisma/engines/*engine* \
    || (echo "ERROR: Prisma engine binaries missing - @prisma/engines postinstall was blocked" && exit 1)

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/generated ./generated

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=rust-builder --chown=nextjs:nodejs /app/rust/target/release/maap-server ./maap-server

USER nextjs

EXPOSE 3000

ENV HOSTNAME=0.0.0.0
ENV PORT=3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=90s --retries=10 \
  CMD ["sh", "/app/scripts/container-health.sh"]

CMD ["sh", "scripts/start-docker.sh"]

# The upstream Umami release channels still ship a single self-migrating image.
FROM node-runtime AS upstream
CMD ["sh", "-ec", "sh scripts/migrate.sh && exec sh scripts/start-docker.sh"]

# Rust serves prerendered HTML, not the traced Next server or its dependencies.
FROM builder AS shells
RUN find .next/server/app -type f ! -name '*.html' -delete

FROM alpine:3.23 AS rust-runtime
LABEL io.maap.runtime="rust"
WORKDIR /app
RUN apk add --no-cache ca-certificates curl \
    && addgroup -S -g 1001 maap && adduser -S -G maap -u 1001 maap
COPY --from=rust-builder /app/rust/target/release/maap-server ./maap-server
COPY --from=builder --chown=maap:maap /app/public ./public
COPY --from=builder /app/.next/static ./.next/static
COPY --from=shells /app/.next/server/app ./.next/server/app
COPY scripts/container-health.sh scripts/start-docker.sh ./scripts/
USER maap
ENV PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=90s --retries=10 \
  CMD ["sh", "/app/scripts/container-health.sh"]
CMD ["sh", "scripts/start-docker.sh"]
