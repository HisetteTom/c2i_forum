FROM grafana/k6:latest
USER root
RUN apk add --no-cache chromium
USER k6
ENV K6_BROWSER_EXECUTED_PATH=/usr/bin/chromium-browser
