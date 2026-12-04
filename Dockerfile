FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public
COPY --chown=node:node LICENSE.txt ./LICENSE.txt
COPY --chown=node:node docs/TERMINI.txt ./docs/TERMINI.txt
RUN mkdir -p /app/data && chown node:node /app/data && chmod 700 /app/data
USER node
ENV BENCH_HOST=0.0.0.0 BENCH_PORT=3210 BENCH_DATA_DIR=/app/data
EXPOSE 3210
CMD ["node","src/server.mjs"]
