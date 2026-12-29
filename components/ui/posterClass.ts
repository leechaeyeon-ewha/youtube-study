export type PosterBtnVariant =
  | "primary"
  | "ghost"
  | "accent"
  | "danger"
  | "danger-solid"
  | "danger-ghost";

export function posterBtn(
  variant: PosterBtnVariant = "primary",
  opts?: { sm?: boolean; lg?: boolean; block?: boolean },
  extra?: string
): string {
  const variantClass =
    variant === "primary"
      ? "primary"
      : variant === "danger-solid"
        ? "danger-solid"
        : variant === "danger-ghost"
          ? "danger-ghost"
          : variant;
  return [
    "btn",
    variantClass,
    opts?.sm ? "sm" : "",
    opts?.lg ? "lg" : "",
    opts?.block ? "block" : "",
    extra ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** 카드형 section / div */
export function posterPanel(extra?: string): string {
  return ["panel", extra].filter(Boolean).join(" ");
}