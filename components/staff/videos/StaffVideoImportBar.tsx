"use client";

type StaffVideoImportBarProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  loading?: boolean;
  hint?: string | null;
  hintIsError?: boolean;
};

export default function StaffVideoImportBar({
  value,
  onChange,
  onSubmit,
  loading = false,
  hint,
  hintIsError = false,
}: StaffVideoImportBarProps) {
  return (
    <div className="staff-vid-import-wrap">
      <label className="staff-vid-import">
        <span className="sr-only">유튜브 주소</span>
        <input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="유튜브 주소를 붙여넣으세요"
          className="control staff-vid-import-input"
          disabled={loading}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onSubmit();
            }
          }}
        />
        <button
          type="button"
          className="btn primary sm shrink-0"
          disabled={loading || !value.trim()}
          onClick={onSubmit}
        >
          {loading ? "가져오는 중…" : "가져오기"}
        </button>
      </label>
      {hint ? (
        <p
          className={`staff-vid-import-hint${hintIsError ? " is-error" : ""}`}
          role={hintIsError ? "alert" : undefined}
        >
          {hint}
        </p>
      ) : (
        <p className="staff-vid-import-hint">
          재생목록 주소는 강좌 하나로, 영상 주소는 영상 하나로 등록돼요.
        </p>
      )}
    </div>
  );
}