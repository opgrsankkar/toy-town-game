# The game's own server and the built pages. Nothing in here is secret: the
# passphrase arrives in TOWN_KEY when the container starts.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npm run build && npm test

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/package.json ./
# ws is the only package the server uses; three.js, the QR code maker and the font are inside dist.
COPY --from=build /app/node_modules/ws ./node_modules/ws
COPY --from=build /app/dist ./dist
COPY --from=build /app/src/server ./src/server
COPY --from=build /app/src/shared ./src/shared
CMD ["node", "--experimental-strip-types", "--disable-warning=ExperimentalWarning", "src/server/index.ts"]
