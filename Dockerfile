
# Dockerfile - Lab 09 model answer
FROM node:24.12-alpine

WORKDIR /app

# Dependencies first
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Application code
COPY tools ./tools
COPY src ./src

# Build HTML pages
RUN mkdir out && for f in src/*.md; do \
    node tools/build.js "$f" "out/$(basename "$f" .md).html"; \
    done

ENV PORT=3000
EXPOSE 3000

# Run as non-root
USER node

CMD ["node", "tools/server.js"]

