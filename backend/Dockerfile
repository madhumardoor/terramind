# TerraMind AI — Backend Container
# Base image: Python 3.11 slim (smaller than full Python image)
FROM python:3.11-slim

# Set working directory inside the container
WORKDIR /app

# Install system dependencies needed by geospatial libraries
# libgdal-dev: required by rasterio and geopandas
# libgeos-dev: required by shapely
# libproj-dev: required by pyproj (coordinate transformations)
# gcc: required to compile some Python packages
RUN apt-get update && apt-get install -y \
    libgdal-dev \
    libgeos-dev \
    libproj-dev \
    gcc \
    g++ \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements first (Docker layer caching)
# If requirements.txt hasn't changed, this layer is reused
COPY requirements.docker.txt .

# Install Python dependencies
# --no-cache-dir reduces image size
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.docker.txt

# Copy application code
COPY app/ ./app/

# Create data directories inside the container
# These will be overridden by volume mounts in docker-compose
RUN mkdir -p /data/raw /data/processed /data/metadata /logs

# Expose the FastAPI port
EXPOSE 8000

# Health check — Docker will restart the container if this fails
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" || exit 1

# Start the application
# --host 0.0.0.0 makes it accessible from outside the container
# --workers 1 is safe for development; increase for production
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]