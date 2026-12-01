#!/bin/sh
# Start the FastCGI server in the background; port must match httpd.conf (-host localhost:24001)
cd "$(dirname "$0")"
nohup java -DFCGI_PORT=24001 -jar lab2.jar > server.log 2>&1 &
echo "started, pid $!"
