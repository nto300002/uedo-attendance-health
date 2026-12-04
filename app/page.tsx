import { requireChatGPTUser, chatGPTSignOutPath } from "./chatgpt-auth";
import { getCurrentUser } from "./server";
import Dashboard from "./dashboard";
import KioskBoard from "./kiosk-board";

export const dynamic = "force-dynamic";

export default async function Home() {
  const identity = await requireChatGPTUser("/");
  const user = await getCurrentUser(identity);
  const signOut = chatGPTSignOutPath("/");
  if (user.role === "kiosk") {
    return <KioskBoard initialUser={user} signOutPath={signOut} />;
  }
  return <Dashboard initialUser={user} signOutPath={signOut} />;
}
