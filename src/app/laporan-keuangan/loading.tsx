import { WorkspaceRouteSkeleton } from "@/components/shared/page-skeleton";

// Desktop tetap layar loading global semula; HP memakai skeleton ringkas + chrome persisten.
export default function LaporanKeuanganLoading() {
  return <WorkspaceRouteSkeleton title="Laporan Keuangan" variant="finance" mobile="finance" desktop="splash" />;
}
