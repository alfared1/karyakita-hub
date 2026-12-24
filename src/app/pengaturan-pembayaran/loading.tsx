import { WorkspaceRouteSkeleton } from "@/components/shared/page-skeleton";

// Desktop tetap layar loading global semula; HP memakai skeleton ringkas + chrome persisten.
export default function PengaturanPembayaranLoading() {
  return <WorkspaceRouteSkeleton title="Pengaturan Pembayaran" variant="finance" mobile="list" desktop="splash" />;
}
