# TerraMind AI — Frontend Container
# Stage 1: Build the React application
FROM node:20-slim AS builder

WORKDIR /app

# Copy package files first (layer caching)
COPY package.json package-lock.json* ./

# Install dependencies
RUN npm ci --silent

# Copy source code
COPY . .

# Build the production bundle
# Output goes to /app/dist/
RUN npm run build

# Stage 2: Serve with Nginx
# Alpine is a minimal Linux — final image is ~25MB
FROM nginx:alpine AS production

# Copy built files from stage 1
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy custom Nginx config
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose port 80
EXPOSE 80

# Nginx runs in the foreground
CMD ["nginx", "-g", "daemon off;"]