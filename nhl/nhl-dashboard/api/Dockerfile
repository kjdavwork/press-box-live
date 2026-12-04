# v1.13.0v: an exact image version (Node 24 LTS; Node 20 stopped getting
# security fixes in April 2026), and npm ci installs exactly what
# package-lock.json lists (without dev dependencies).
FROM node:24.22.3-alpine3.24
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
EXPOSE 3000
CMD ["node", "server.js"]
