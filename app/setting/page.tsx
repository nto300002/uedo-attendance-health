import { redirect } from "next/navigation";
import { requireChatGPTUser, chatGPTSignOutPath } from "../chatgpt-auth";
import { getCurrentUser, isManager } from "../server";
import { isValidDate } from "@/lib/validation";
import SettingClient from "./setting-client";

export const dynamic = "force-dynamic";

export default async function SettingPage({
  searchParams,
}: {
  searchParams?: Promise<{ date?: string | string[] }>;
}) {
  const identity = await requireChatGPTUser("/setting");
  const user = await getCurrentUser(identity);
  if (!isManager(user)) {
    redirect("/");
  }
  const params = searchParams ? await searchParams : undefined;
  const rawDate = Array.isArray(params?.date) ? params?.date[0] : params?.date;
  const initialDate = isValidDate(rawDate) ? rawDate : undefined;

  return (
    <SettingClient
      initialUser={user}
      initialDate={initialDate}
      signOutPath={chatGPTSignOutPath("/")}
    />
  );
}
