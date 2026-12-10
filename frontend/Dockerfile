FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_DEMO_EMAIL=
ENV VITE_DEMO_EMAIL=$VITE_DEMO_EMAIL
RUN npx vite build

# nginx serves the built files and forwards /api to the backend, so the browser sees one origin.
# The unprivileged image runs nginx as a normal user (uid 101) on port 8080 instead of root on 80.
FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
