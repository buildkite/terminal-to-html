FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl unzip libasound2 libatk-bridge2.0-0 libdbus-1-3 \
    libgbm1 libnss3 libxcomposite1 libxdamage1 libxfixes3 libxkbcommon0 libxrandr2 \
    && rm -rf /var/lib/apt/lists/*

RUN curl -fsSL https://storage.googleapis.com/chrome-for-testing-public/159.0.8154.107/linux64/chrome-headless-shell-linux64.zip -o /tmp/chrome.zip \
    && echo '1d9dc38e80e56bf5e2924cb884b0a28323657c10def0a600649c95b48a245fad  /tmp/chrome.zip' | sha256sum -c - \
    && unzip -q /tmp/chrome.zip -d /opt && rm /tmp/chrome.zip \
    && /opt/chrome-headless-shell-linux64/chrome-headless-shell --version

WORKDIR /test
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY browser.mjs index.html main.js worker.ts ./
USER node
ENV HOME=/tmp
WORKDIR /tmp
CMD ["sh", "-ec", "cp /test/index.html /test/main.js /test/worker.ts .; echo '{\"private\":true}' > package.json; npm install --offline --ignore-scripts --no-audit --no-fund --no-save /package.tgz; node /test/browser.mjs"]
