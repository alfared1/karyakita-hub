import { WorkspaceRouteSkeleton } from "@/components/shared/page-skeleton";

// Desktop tetap layar loading global semula; HP memakai skeleton ringkas + chrome persisten.
export default function PembukuanLoading() {
  return <WorkspaceRouteSkeleton title="Pembukuan" variant="finance" mobile="finance" desktop="splash" />;
}
