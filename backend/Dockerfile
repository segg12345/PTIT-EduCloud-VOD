FROM node:22-alpine

# Cai dat FFmpeg phuc vu nen video HLS ABR & ma hoa AES-128
RUN apk add --no-cache ffmpeg openssl

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

RUN mkdir -p /app/data /app/tmp-transcode

EXPOSE 4001 4002

CMD ["node", "dist/server.js"]
