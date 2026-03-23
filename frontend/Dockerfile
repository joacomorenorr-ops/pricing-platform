FROM node:20-alpine AS builder

ARG API_INTERNAL_URL=http://backend:3000
ENV API_INTERNAL_URL=${API_INTERNAL_URL}

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED 1
RUN npm run build

FROM node:20-alpine AS production

ARG API_INTERNAL_URL=http://backend:3000
ENV API_INTERNAL_URL=${API_INTERNAL_URL}

WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

USER appuser
EXPOSE 3001
ENV PORT 3001
ENV NEXT_TELEMETRY_DISABLED 1
ENV HOSTNAME "0.0.0.0"

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD wget -qO- http://127.0.0.1:3001/ || exit 1

CMD ["node", "server.js"]
