FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY server.mjs ./
COPY src ./src
COPY public ./public

ENV NODE_ENV=production
EXPOSE 8080

CMD ["node", "server.mjs"]
