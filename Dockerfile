FROM node:22-bookworm-slim

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Render injects PORT=10000; server.mjs already reads process.env.PORT.
# EXPOSE is documentation only; CMD must stay a long-running server.
ENV NODE_ENV=production
EXPOSE 10000
CMD ["npm", "start"]

