# V4: exact image versions (Node 24 LTS; Node 20 stopped getting security
# fixes in April 2026), and npm ci installs exactly what package-lock.json lists.
FROM node:24.22.3-alpine3.24 AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

RUN npm run build

FROM nginx:1.31.8-alpine

COPY --from=builder /app/dist /usr/share/nginx/html
# nginx.conf is a template: at start the image fills in ${NGINX_LOCAL_RESOLVERS}
# (the container's DNS servers) and writes /etc/nginx/conf.d/default.conf.
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/templates/default.conf.template
# V3: the security headers nginx.conf includes in several places.
COPY security-headers.conf /etc/nginx/snippets/security-headers.conf
# V4: the front page's own Content-Security-Policy (not sent with the apps).
COPY csp.conf /etc/nginx/snippets/csp.conf

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
