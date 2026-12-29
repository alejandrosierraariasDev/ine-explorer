FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && test -f dist/server.js && npm prune --omit=dev
ENV PORT=8080
ENV NODE_OPTIONS="--max-old-space-size=96 --max-semi-space-size=1"
EXPOSE 8080
USER node
CMD ["npm", "start"]
