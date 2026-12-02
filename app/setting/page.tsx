import { redirect } from "next/navigation";
import { requireChatGPTUser, chatGPTSignOutPath } from "../chatgpt-auth";
import { getCurrentUser, isManager } from "../server";
import SettingClient from "./setting-client";

export const dynamic = "force-dynamic";

export default async function SettingPage() {
  const identity = await requireChatGPTUser("/setting");
  const user = await getCurrentUser(identity);
  if (!isManager(user)) {
    redirect("/");
  }
  return <SettingClient initialUser={user} signOutPath={chatGPTSignOutPath("/")} />;
}
