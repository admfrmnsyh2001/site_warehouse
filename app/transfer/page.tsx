import { DocumentScreen } from "@/components/document-screen";

export default function TransferPage() {
  return (
    <DocumentScreen
      docType="TRANSFER"
      title="Transfer antar gudang site"
      description="Pindahkan stok dari satu gudang site ke gudang site lain dalam proyek yang sama."
      actionLabel="Catat transfer"
    />
  );
}
