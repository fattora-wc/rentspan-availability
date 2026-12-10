FROM node:22-alpine
RUN apk add --no-cache openssl
EXPOSE 3000
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm install --no-audit --no-fund && npm cache clean --force
COPY . .
RUN npx prisma generate && npm run build
CMD ["sh", "-c", "npx prisma migrate deploy && npm run start"]
