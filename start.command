#!/bin/bash
cd "$(dirname "$0")"
export DEV_LOGIN=1
echo "Dang mo trang Lop Hoc Tieng Trung tai http://localhost:3000"
open http://localhost:3000 2>/dev/null || xdg-open http://localhost:3000 2>/dev/null
node server.js
