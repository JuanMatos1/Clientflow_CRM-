FROM node:24-bookworm-slim AS build

WORKDIR /workspace
RUN corepack enable && corepack prepare pnpm@11.17.0 --activate

COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm prisma:generate
RUN pnpm build

FROM node:24-bookworm-slim AS runner

WORKDIR /workspace
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
RUN corepack enable && corepack prepare pnpm@11.17.0 --activate
COPY --from=build /workspace /workspace

EXPOSE 3000
CMD ["pnpm", "--filter", "@project/web", "start"]
