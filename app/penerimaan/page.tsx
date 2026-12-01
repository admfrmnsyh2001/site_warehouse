import { DocumentScreen } from "@/components/document-screen";

export default function PenerimaanPage() {
  return (
    <DocumentScreen
      docType="IN"
      title="Barang masuk"
      description="Catat barang yang diterima beserta foto surat jalan. Stok bertambah begitu disimpan."
      actionLabel="Catat barang masuk"
    />
  );
}
