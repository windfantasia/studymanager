FROM node:24.24.0-bookworm-slim AS build
WORKDIR /app
RUN npm install -g pnpm@11.25.0
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm test && pnpm typecheck && pnpm build
RUN CI=true pnpm prune --prod

FROM node:24.24.0-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN node_modules/.bin/playwright install --with-deps --only-shell chromium && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY migrations ./migrations
COPY src/server ./src/server
COPY src/shared ./src/shared
RUN mkdir data && chown node:node data
USER node
EXPOSE 3000
CMD ["node","src/server/index.ts"]
