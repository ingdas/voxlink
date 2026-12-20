# The play statistics collector (server.mjs): Node's built-in SQLite, no dependencies. Mount a volume on /data.
FROM node:24-alpine
WORKDIR /app
COPY server.mjs .
ENV PORT=3000 DB=/data/stats.db NODE_NO_WARNINGS=1
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
USER node
CMD ["node", "server.mjs"]
