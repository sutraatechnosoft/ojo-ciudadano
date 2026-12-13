FROM node:22-alpine
WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
# Las variables NEXT_PUBLIC_* quedan fijadas al compilar.
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ARG NEXT_PUBLIC_MAP_LAT
ARG NEXT_PUBLIC_MAP_LON
ARG NEXT_PUBLIC_MAP_ZOOM
RUN pnpm run build

RUN mkdir -p /data/uploads && chown -R node:node /data/uploads .next
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "-p", "3000"]
