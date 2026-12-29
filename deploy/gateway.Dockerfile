FROM nginx:1.30-alpine
COPY gateway.conf.template /etc/nginx/templates/default.conf.template
