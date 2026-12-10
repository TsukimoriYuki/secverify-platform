import { CliLabCard } from "@/components/sandbox/CliLabCard";
import { PcapLabCard } from "@/components/sandbox/PcapLabCard";
import { SqlLabCard } from "@/components/sandbox/SqlLabCard";

/** ブラウザ完結の専用ページ（/sql-lab・/cli-lab・/pcap-lab）への起動カード。演習タブの中に、1 か所だけ置く */
export function BrowserLabCards() {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <SqlLabCard />
      <CliLabCard />
      <PcapLabCard />
    </div>
  );
}
