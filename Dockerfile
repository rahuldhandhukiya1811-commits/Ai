FROM node:24-alpine

# Install ffmpeg + python3 + yt-dlp dependencies
RUN apk add --no-cache ffmpeg python3 py3-pip curl && \
    curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp && \
    chmod a+rx /usr/local/bin/yt-dlp

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY src/ ./src/

RUN mkdir -p uploads outputs

EXPOSE 3000

CMD ["node", "src/server.js"]
