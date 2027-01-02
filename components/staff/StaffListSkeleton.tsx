/** 관리자·강사 목록 첫 로딩 시 카드 영역 자리 표시 */
export default function StaffListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="staff-list-skeleton space-y-3 px-4 py-4 md:px-5" aria-busy="true" aria-label="목록 불러오는 중">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="h-14 animate-pulse rounded-lg bg-slate-200/80 dark:bg-zinc-800/80"
        />
      ))}
    </div>
  );
}