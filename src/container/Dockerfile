# Plicea in a container: the program of a real workspace (adp-workspace.mjs), with the git it reads and writes clones
# with. Build it in the folder of the download: docker build -t plicea .
FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data /workspace \
  && chown node:node /data /workspace

WORKDIR /opt/plicea
COPY adp-workspace.mjs LICENSE ./

# It listens on every address of the container; what is kept of accounts and sign-ins goes to /data, and the folders a
# person opens are under /workspace. The administration portal sets up its own data folder, which can be /data/portal.
ENV PLICEA_BIND_ADDRESS=0.0.0.0 \
    PLICEA_DATA_FOLDER=/data/system \
    PLICEA_SETTINGS_FOLDER=/data/settings

USER node
VOLUME ["/data", "/workspace"]
EXPOSE 4850 4851

CMD ["node", "/opt/plicea/adp-workspace.mjs", "/workspace", "--port", "4850", "--admin-port", "4851", "--no-open"]
