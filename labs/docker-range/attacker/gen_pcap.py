#!/usr/bin/env python3
"""Mission 4 用の PCAP を生成する（標準ライブラリのみ・本物の libpcap 形式）。

内容: 普通の DNS 通信に混ざって、`<連番>.<base64url の断片>.sync.corp-update.test` という
      不自然な DNS クエリが並ぶ（DNS トンネリングによるデータ持ち出し）。
      断片を連番順につなぎ、base64url としてデコードすると旗が現れる。
"""
import base64
import struct
import sys

FLAG4 = "FLAG{pcap_exfil_hidden_in_dns_b64_2e64}"
MAGIC = 0xA1B2C3D4  # libpcap（マイクロ秒精度・リトルエンディアン）


def checksum(data: bytes) -> int:
    if len(data) % 2:
        data += b"\x00"
    s = sum(struct.unpack("!%dH" % (len(data) // 2), data))
    while s >> 16:
        s = (s & 0xFFFF) + (s >> 16)
    return ~s & 0xFFFF


def dns_query(txid: int, name: str, qtype: int = 1) -> bytes:
    q = b"".join(bytes([len(p)]) + p.encode() for p in name.split(".")) + b"\x00"
    return struct.pack("!HHHHHH", txid, 0x0100, 1, 0, 0, 0) + q + struct.pack("!HH", qtype, 1)


def frame(src_ip: str, dst_ip: str, sport: int, dport: int, payload: bytes) -> bytes:
    ip = lambda a: bytes(int(x) for x in a.split("."))
    udp_len = 8 + len(payload)
    udp = struct.pack("!HHHH", sport, dport, udp_len, 0) + payload  # UDP チェックサム 0 は IPv4 で許可
    total = 20 + len(udp)
    hdr = struct.pack("!BBHHHBBH4s4s", 0x45, 0, total, 0x1234, 0x4000, 64, 17, 0, ip(src_ip), ip(dst_ip))
    hdr = hdr[:10] + struct.pack("!H", checksum(hdr)) + hdr[12:]
    eth = bytes.fromhex("02420a000002") + bytes.fromhex("02420a000001") + b"\x08\x00"
    return eth + hdr + udp


def main(out: str) -> None:
    encoded = base64.urlsafe_b64encode(FLAG4.encode()).decode().rstrip("=")
    size = 14
    chunks = [encoded[i : i + size] for i in range(0, len(encoded), size)]
    noise = ["www.example.com", "cdn.example.net", "updates.example.org", "mail.example.com", "api.example.com"]

    packets = []
    t = 1_700_000_000.0
    txid = 0x2000
    victim, resolver = "10.0.0.15", "10.0.0.2"
    seq = 0
    for i, host in enumerate(noise):  # 普通の通信
        packets.append((t, frame(victim, resolver, 40000 + i, 53, dns_query(txid, host))))
        t += 0.35
        txid += 1
    for chunk in chunks:  # 持ち出し（間に普通の通信が混ざる）
        packets.append((t, frame(victim, resolver, 41000 + seq, 53, dns_query(txid, f"{seq:02d}.{chunk}.sync.corp-update.test"))))
        t += 0.8
        txid += 1
        seq += 1
        packets.append((t, frame(victim, resolver, 42000 + seq, 53, dns_query(txid, noise[seq % len(noise)]))))
        t += 0.4
        txid += 1
    # 持ち出しの終了を知らせる TXT クエリ
    packets.append((t, frame(victim, resolver, 43000, 53, dns_query(txid, "done.sync.corp-update.test", 16))))

    with open(out, "wb") as f:
        f.write(struct.pack("<IHHiIII", MAGIC, 2, 4, 0, 0, 65535, 1))  # linktype 1 = Ethernet
        for ts, data in packets:
            sec = int(ts)
            f.write(struct.pack("<IIII", sec, int((ts - sec) * 1_000_000), len(data), len(data)))
            f.write(data)
    print(f"wrote {out} ({len(packets)} packets)")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "exfil_traffic.pcap")
