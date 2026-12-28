# syntax=docker/dockerfile:1

# Image of the study application.
#
# Stages:
#   dev      dependencies installed, used for the development server and for
#            lint, format, type check, and unit tests
#   build    production build of the application
#   runtime  the build output only, run by a non-root user
#
# Supported platforms: linux/amd64 and linux/arm64, on glibc (Debian).
# The base image is pinned by digest. Update the tag and the digest together.

ARG NODE_IMAGE=node:26.15.1-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e

FROM ${NODE_IMAGE} AS base
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false
WORKDIR /workspace

# ---------------------------------------------------------------------------
FROM base AS dev

# The folders exist with the right owner before they become volume mount
# points, so the non-root user can write to them.
RUN mkdir -p apps/web/node_modules packages/content/node_modules node_modules \
    && chown -R node:node /workspace
USER node

# Manifests first: the dependency layer is reused until one of them changes.
COPY --chown=node:node package.json package-lock.json .npmrc ./
COPY --chown=node:node apps/web/package.json apps/web/package.json
COPY --chown=node:node packages/content/package.json packages/content/package.json
RUN --mount=type=cache,target=/home/node/.npm,uid=1000,gid=1000 \
    npm ci

ENV NODE_ENV=development
EXPOSE 3000
# Listen on all addresses inside the container. Compose publishes the port
# on 127.0.0.1 of the host only.
CMD ["npm", "run", "dev", "--workspace", "@study-rig/web", "--", "--host", "0.0.0.0"]

# ---------------------------------------------------------------------------
FROM dev AS build

COPY --chown=node:node tsconfig.base.json ./
COPY --chown=node:node packages/ packages/
COPY --chown=node:node apps/ apps/
ENV NODE_ENV=production
RUN npm run build

# ---------------------------------------------------------------------------
FROM base AS runtime

ARG APP_VERSION=0.0.0
# The folder with the study content, relative to the repository root.
ARG CONTENT_SOURCE=content
LABEL org.opencontainers.image.title="study-rig-web" \
      org.opencontainers.image.description="Local study application for a certification exam" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="${APP_VERSION}"

# CONTENT_ROOT holds the `content/` folder that the server reads at start.
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATA_DIR=/data \
    CONTENT_ROOT=/opt/study \
    MIGRATIONS_DIR=/app/drizzle
WORKDIR /app

# The application files belong to root and are read-only for the runtime user.
COPY --from=build --chown=root:root /workspace/apps/web/.output/ ./
COPY --from=build --chown=root:root /workspace/apps/web/drizzle/ ./drizzle/
# The study content changes most often, so it is the last layer.
COPY --chown=root:root ${CONTENT_SOURCE}/ /opt/study/content/

# The only writable location. Compose mounts the host data folder here.
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --start-interval=1s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "server/index.mjs"]
