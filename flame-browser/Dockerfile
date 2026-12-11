FROM node:22-bookworm-slim
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/playwright
WORKDIR /worker
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
 && npx playwright install --with-deps --only-shell chromium \
 && chmod -R a+rX /opt/playwright
COPY worker.mjs ./
USER node
EXPOSE 7348
CMD ["node","worker.mjs"]
