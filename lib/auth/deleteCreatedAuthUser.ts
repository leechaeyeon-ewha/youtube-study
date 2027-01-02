import type { SupabaseClient } from "@supabase/supabase-js";

/** 프로필 저장 실패 시 방금 만든 auth 사용자 제거 */
export async function deleteCreatedAuthUser(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  await supabase.auth.admin.deleteUser(userId);
}