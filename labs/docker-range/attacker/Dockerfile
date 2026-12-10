# 分析・攻撃ツールボックス（軽量 Alpine）
FROM alpine:3.20
RUN apk add --no-cache bash curl jq nmap nmap-scripts sqlite tcpdump tshark python3 netcat-openbsd bind-tools binutils file less nano
WORKDIR /workspace
COPY gen_pcap.py /opt/gen_pcap.py
# 本物の libpcap 形式のキャプチャを、ビルド時に生成する（HTTP/DNS 風の通信に、持ち出しデータが紛れ込む）
RUN mkdir -p /workspace/captures && python3 /opt/gen_pcap.py /workspace/captures/exfil_traffic.pcap && rm -f /opt/gen_pcap.py
COPY MISSIONS.txt /workspace/MISSIONS.txt
CMD ["sleep", "infinity"]
