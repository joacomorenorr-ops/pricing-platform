FROM node:20-alpine AS builder

# The backend URL that the browser will use (baked into Next.js at build time)
ARG NEXT_PUBLIC_API_URL=https://divisual-project-pricing-backend.tflta7.easypanel.host
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}

# Internal URL for SSR calls (server-side rendering)
ARG API_INTERNAL_URL=http://divisual_project_pricing-backend:3000
ENV API_INTERNAL_URL=${API_INTERNAL_URL}

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:20-alpine AS production

WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

USER appuser
EXPOSE 3000
ENV PORT=3000
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME="0.0.0.0"

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD wget -qO- http://127.0.0.1:3000/ || exit 1

CMD ["node", "server.js"]
