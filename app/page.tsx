import { requireChatGPTUser, chatGPTSignOutPath } from "./chatgpt-auth";
import { getCurrentUser } from "./server";
import Dashboard from "./dashboard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const identity = await requireChatGPTUser("/");
  const user = await getCurrentUser(identity);
  return <Dashboard initialUser={user} signOutPath={chatGPTSignOutPath("/")} />;
}
