# Not tested in the build environment: build the web app, then the Rust API, serve both from one container.
FROM node:22 AS web
WORKDIR /w
COPY frontend/ .
RUN npm ci || npm install
RUN npm run build

FROM rust:1.82 AS api
WORKDIR /a
COPY backend/ .
RUN cargo build --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=api /a/target/release/vishwas-os-api /usr/local/bin/api
COPY --from=web /w/dist /srv/dist
ENV FRONTEND_DIST=/srv/dist DATA_DIR=/data PORT=8787
VOLUME /data
EXPOSE 8787
CMD ["api"]
