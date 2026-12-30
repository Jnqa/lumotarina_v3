# Supported LTS runtime; a clean build never receives local secret files.
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --silent
COPY --chown=node:node . .
ENV NODE_ENV=production
USER node
EXPOSE 3111
CMD ["node", "--dns-result-order=ipv4first", "--no-network-family-autoselection", "index.js"]
