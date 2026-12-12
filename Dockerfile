# Use glibc to match the locked native Next.js dependency
FROM node:22-bookworm-slim AS base

# Video Ad Workshop runtime: ffmpeg assembles scene media into the final vertical MP4.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install dependencies only when needed
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Production acceptance gate — keep Cloud Build aligned with GitHub CI.
RUN node tests/system-switch-multiplayer-regression.cjs
RUN node tests/mandate-guidance-staff-regression.cjs
RUN node tests/recent-features.cjs
RUN node tests/admin-company-movement-regression.cjs
RUN node tests/regional-manager-daily-workflow-regression.cjs
RUN node tests/sunshine-notification-routing-regression.cjs
RUN node tests/regional-system-switch-gate-regression.cjs
RUN node tests/burning-river-company-time-continuity.cjs
RUN node tests/system-switch-currency-display.cjs
RUN node tests/agentic-bridger-regression.cjs
RUN node tests/file-folder-customer-door-purchase-regression.cjs
RUN node tests/file-folder-pricing-contract-regression.cjs
RUN node tests/wiring.cjs
RUN node tests/environment-grade.cjs
RUN node tests/pro-file-folder-textured-world-regression.cjs
RUN node tests/pro-file-folder-building-plan-parts-speed-bay-regression.cjs
RUN node tests/pro-file-folder-official-artwork-regression.cjs
RUN node tests/file-folder-luxury-mechanization-regression.cjs
RUN node tests/file-folder-public-mechanized-preview-regression.cjs
RUN node tests/file-folder-enterprise-depth-regression.cjs
RUN node tests/adaptive-runtime.cjs
RUN node tests/communication-security.cjs
RUN node tests/recovery-desk.cjs
RUN node tests/commerce-ledger-regression.cjs
RUN node tests/video-ad-workshop.cjs
RUN node tests/weave-narration-studio.cjs
RUN npx tsc --noEmit
RUN npm run build

# Android loopback rehearsal: deliberately omit private training media.
# The final production target below remains unchanged.
FROM base AS phone-preview
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 WEAVE_DISABLE_PUSH_WORKER=1
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
RUN rm -rf -- /app/private && test ! -e /app/private
CMD ["node", "server.js"]

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
# Keep approved Agent training media outside the public web root; the authenticated
# /api/agent/training/video route reads this private file at runtime.
COPY --from=builder --chown=nextjs:nodejs /app/private/agent-training ./private/agent-training
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000/api/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

CMD ["node", "server.js"]
