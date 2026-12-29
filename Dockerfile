# Stage 1: Build frontend (React + Vite)
FROM node:22-alpine AS builder
WORKDIR /build

RUN corepack enable && corepack prepare pnpm@latest --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY index.html tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts tailwind.config.js postcss.config.js components.json ./
COPY public ./public
COPY src ./src

RUN pnpm build

# Stage 2: Production runtime (Nginx + PocketBase + Python reconcile daemon)
FROM alpine:3.21

ARG TARGETARCH=amd64

RUN apk add --no-cache nginx ca-certificates curl unzip python3 tzdata \
    && mkdir -p /workspace/app /workspace/pocketbase-bin/pb_data /workspace/logs /run/nginx

# Download latest PocketBase matching container architecture
RUN set -eu; \
    case "${TARGETARCH}" in \
      amd64|x86_64) PB_ARCH="linux_amd64.zip" ;; \
      arm64|aarch64) PB_ARCH="linux_arm64.zip" ;; \
      *) echo "Unsupported arch: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    PB_URL="$(curl -fsSL https://api.github.com/repos/pocketbase/pocketbase/releases/latest | grep -Eo '"browser_download_url": "[^"]+' | cut -d'"' -f4 | grep "${PB_ARCH}" | head -n 1)"; \
    test -n "${PB_URL}"; \
    curl -fsSL "${PB_URL}" -o /tmp/pb.zip; \
    unzip -q /tmp/pb.zip pocketbase -d /workspace/pocketbase-bin; \
    chmod +x /workspace/pocketbase-bin/pocketbase; \
    rm -f /tmp/pb.zip

# Copy built frontend and PocketBase hooks
COPY --from=builder /build/dist /workspace/app/dist
COPY pb_hooks /workspace/pocketbase-bin/pb_hooks

# Nginx config, SQLite backup sync & entrypoint (non-root friendly for Hugging Face Spaces UID 1000)
COPY deploy/nginx.conf /etc/nginx/nginx.conf
COPY deploy/pb_sync.py /usr/local/bin/pb_sync.py
COPY deploy/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh /usr/local/bin/pb_sync.py \
    && chmod +x /usr/local/bin/docker-entrypoint.sh /usr/local/bin/pb_sync.py \
    && adduser -D -u 1000 appuser \
    && chown -R 1000:1000 /workspace /var/lib/nginx /var/log/nginx

ENV TZ=Asia/Shanghai \
    VIBEX_APP_ID=app-97b9c39d5cc44f92868206b9027e648c

USER 1000
EXPOSE 8080
VOLUME ["/workspace/pocketbase-bin/pb_data"]

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
