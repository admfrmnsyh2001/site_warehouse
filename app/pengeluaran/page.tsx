import { DocumentScreen } from "@/components/document-screen";

export default function PengeluaranPage() {
  return (
    <DocumentScreen
      docType="OUT"
      title="Barang keluar"
      description="Catat barang, jumlah, nama yang mengambil, waktu, dan fotonya. Stok berkurang dan tidak bisa melebihi saldo."
      actionLabel="Catat barang keluar"
    />
  );
}
