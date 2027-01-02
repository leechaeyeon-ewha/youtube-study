/** 강사 API 응답에서 parent_phone 제거 */
export function omitParentPhoneFromStudentRow(
  row: Record<string, unknown>
): Record<string, unknown> {
  if (!Object.prototype.hasOwnProperty.call(row, "parent_phone")) {
    return row;
  }
  const { parent_phone: _removed, ...rest } = row;
  return rest;
}

export function omitParentPhoneFromStudentRows(
  rows: Record<string, unknown>[]
): Record<string, unknown>[] {
  return rows.map(omitParentPhoneFromStudentRow);
}