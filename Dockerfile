FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY web/package.json web/package.json
RUN npm ci
COPY tsconfig.json ./
COPY src src
COPY web web
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY web/package.json web/package.json
RUN npm ci --omit=dev --workspaces=false
COPY --from=build /app/dist/shared dist/shared
USER node

FROM runtime AS inventory
COPY --from=build /app/dist/inventory dist/inventory
EXPOSE 8081
CMD ["node", "dist/inventory/server.js"]

FROM runtime AS fulfillment
COPY --from=build /app/dist/fulfillment dist/fulfillment
EXPOSE 8082
CMD ["node", "dist/fulfillment/server.js"]

FROM runtime AS gateway
COPY --from=build /app/dist/gateway dist/gateway
COPY --from=build /app/web/dist web/dist
EXPOSE 8080
CMD ["node", "dist/gateway/server.js"]
