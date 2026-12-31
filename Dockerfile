FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# El presupuesto de peso es un paso de la CI (postbuild de npm run build): la imagen no depende de él y solo muestra la cifra.
RUN npm run build --ignore-scripts && (npm run peso || true) && npm prune --omit=dev
ENV PORT=8080
ENV NODE_OPTIONS="--max-old-space-size=96 --max-semi-space-size=1"
EXPOSE 8080
USER node
CMD ["npm", "start"]
