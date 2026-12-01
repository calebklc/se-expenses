FROM node:22-slim AS build
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app
COPY . .
RUN pnpm install --no-frozen-lockfile
RUN pnpm --filter guest build       # emits traildepot/wasm/component.wasm
RUN pnpm build                      # emits dist/client (SPA shell = index.html)

FROM trailbase/trailbase:0.37.2
USER root
WORKDIR /app
COPY --from=build --chown=trailbase:trailbase /app/dist/client /app/public
COPY --from=build --chown=trailbase:trailbase /app/traildepot /app/traildepot
USER trailbase
EXPOSE 4000
CMD ["/app/trail","--depot","/app/traildepot","run","--address","0.0.0.0:4000","--public-dir","/app/public","--spa"]
