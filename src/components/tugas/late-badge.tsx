import { cn } from "@/lib/utils";

/** Label merah "Terlambat": tenggat lewat & hasil belum dikumpulkan (lihat isTaskLate). */
export function LateBadge({ days, className }: { days?: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[#DC2626]/10 px-2 py-0.5 text-[11px] font-semibold leading-4 text-[#DC2626] dark:bg-[#F87171]/15 dark:text-[#F87171]",
        className
      )}
      title={days ? `Lewat ${days} hari dari tenggat` : "Lewat tenggat"}
      data-task-late={days ?? ""}
    >
      Terlambat
    </span>
  );
}
