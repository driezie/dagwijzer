FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server.js ./
COPY src ./src
COPY publiek ./publiek
RUN mkdir -p /data && chown node:node /data
ENV NODE_ENV=production DATA_MAP=/data PORT=3000 VNC_POORT=5500
VOLUME /data
EXPOSE 3000 5500
USER node
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:3000/gezond || exit 1
CMD ["node", "server.js"]
