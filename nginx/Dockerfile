FROM nginx:1.27-alpine
# 1 worker supaya urutan round-robin tidak terpecah per worker
RUN sed -i 's/^worker_processes.*/worker_processes 1;/' /etc/nginx/nginx.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf
